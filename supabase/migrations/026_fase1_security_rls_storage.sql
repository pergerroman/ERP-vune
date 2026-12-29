-- 026_fase1_security_rls_storage.sql
-- Fase 1 (P0): Hardening de Auth/roles, RLS, auditoría sin secretos, inmutabilidad de quote_number,
-- privilegios de schema private y buckets Storage (erp-documents / user-avatars).

create schema if not exists private;

-- ============================================================================
-- 1. Rol 'qa', whitelist private.approved_team_emails y handle_new_user()
-- ============================================================================

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'designer', 'qa', 'client', 'provider', 'collaborator'));

create table if not exists private.approved_team_emails (
  email text primary key,
  assigned_role text not null default 'designer' check (assigned_role in ('admin', 'designer')),
  note text,
  created_at timestamptz not null default now()
);

revoke all on table private.approved_team_emails from public, anon, authenticated;

insert into private.approved_team_emails (email, assigned_role, note)
values
  ('roman@estudiovune.com', 'admin', 'Socio fundador / Administrador'),
  ('pergerroman20@gmail.com', 'admin', 'Administrador alternativo'),
  ('luanarioseco@gmail.com', 'designer', 'Diseñadora / Equipo interno'),
  ('luana@estudiovune.com', 'designer', 'Diseñadora / Correo estudio')
on conflict (email) do update set
  assigned_role = excluded.assigned_role,
  note = excluded.note;

-- Sincronización idempotente de roles existentes emparejando user_code y correo en auth.users
update public.profiles p
set role = v.target_role
from (
  values
    ('USR-0001', 'roman@estudiovune.com', 'admin'),
    ('USR-0002', 'luanarioseco@gmail.com', 'designer'),
    ('USR-0003', 'qa.tester@estudiovune.com', 'qa')
) as v(target_code, target_email, target_role)
where p.user_code = v.target_code
  and p.role is distinct from v.target_role
  and exists (
    select 1
    from auth.users u
    where u.id = p.id
      and lower(trim(u.email)) = v.target_email
      and (v.target_role = 'qa' or u.email_confirmed_at is not null)
  );

-- Reemplazar handle_new_user(): nunca confiar en raw_user_meta_data->>'role'; default 'qa'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_email text;
  v_role text;
  v_full_name text;
begin
  v_email := lower(trim(coalesce(new.email, '')));

  select a.assigned_role
    into v_role
  from private.approved_team_emails a
  where a.email = v_email;

  v_role := coalesce(v_role, 'qa');
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'Usuario'
  );

  insert into public.profiles (id, full_name, role, avatar_initials)
  values (
    new.id,
    v_full_name,
    v_role,
    upper(left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), nullif(v_email, ''), 'US'), 2))
  )
  on conflict (id) do nothing;

  if length(v_email) > 0 then
    insert into public.user_emails (user_id, email, is_primary, is_verified, verified_at)
    values (
      new.id,
      v_email,
      true,
      (new.email_confirmed_at is not null),
      new.email_confirmed_at
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ============================================================================
-- 2. audit_logs solo para Admin + redacción de secretos en user_emails
-- ============================================================================

drop policy if exists "Internal team can read audit_logs" on public.audit_logs;
drop policy if exists "Admin can read audit_logs" on public.audit_logs;
create policy "Admin can read audit_logs" on public.audit_logs
  for select to authenticated
  using (public.is_admin());

create or replace function private.redact_user_email_audit_data(p_data jsonb)
returns jsonb
language plpgsql
immutable
set search_path = private
as $$
declare
  v_result jsonb := p_data;
  v_key text;
begin
  if v_result is null or jsonb_typeof(v_result) <> 'object' then
    return v_result;
  end if;

  foreach v_key in array array['verification_token_hash', 'verification_expires_at', 'email']
  loop
    if v_result ? v_key and (v_result -> v_key) <> 'null'::jsonb then
      v_result := jsonb_set(v_result, array[v_key], to_jsonb('[REDACTED]'::text), false);
    end if;
  end loop;

  return v_result;
end;
$$;

create or replace function private.record_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_old jsonb;
  v_new jsonb;
  v_source jsonb;
  v_record_id text;
  v_record_code text;
  v_changed text[] := '{}';
  v_key text;
begin
  v_actor_id := auth.uid();
  if v_actor_id is not null then
    select role into v_actor_role from public.profiles where id = v_actor_id;
  else
    v_actor_role := 'system';
  end if;

  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_source := v_new;
    v_record_id := coalesce(v_source->>'id', v_source->>'key', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_new) as k;
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_source := v_old;
    v_record_id := coalesce(v_source->>'id', v_source->>'key', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_old) as k;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_source := v_new;
    v_record_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'key', v_old->>'key', '');
    -- Calcular changed_fields antes de redactar para conservar auditoría de resend_verification
    for v_key in select jsonb_object_keys(v_new)
    loop
      if (v_old -> v_key) is distinct from (v_new -> v_key) then
        v_changed := array_append(v_changed, v_key);
      end if;
    end loop;
    if array_length(v_changed, 1) is null then
      return new;
    end if;
  end if;

  v_record_code := coalesce(
    v_source->>'user_code',
    v_source->>'client_code',
    v_source->>'project_code',
    v_source->>'task_code',
    v_source->>'quote_number',
    v_source->>'ticket_code',
    v_source->>'key'
  );

  if tg_table_name = 'user_emails' then
    v_old := private.redact_user_email_audit_data(v_old);
    v_new := private.redact_user_email_audit_data(v_new);
  end if;

  insert into public.audit_logs (
    table_name, record_id, record_code, action, actor_id, actor_role, old_data, new_data, changed_fields
  ) values (
    tg_table_name, v_record_id, v_record_code, tg_op, v_actor_id, coalesce(v_actor_role, 'unknown'), v_old, v_new, v_changed
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Saneamiento histórico no destructivo de registros existentes de user_emails en audit_logs
update public.audit_logs
set
  old_data = private.redact_user_email_audit_data(old_data),
  new_data = private.redact_user_email_audit_data(new_data)
where table_name = 'user_emails'
  and (
    (old_data is not null and (
      (old_data ? 'verification_token_hash' and (old_data -> 'verification_token_hash') <> 'null'::jsonb and old_data->>'verification_token_hash' is distinct from '[REDACTED]')
      or (old_data ? 'verification_expires_at' and (old_data -> 'verification_expires_at') <> 'null'::jsonb and old_data->>'verification_expires_at' is distinct from '[REDACTED]')
      or (old_data ? 'email' and (old_data -> 'email') <> 'null'::jsonb and old_data->>'email' is distinct from '[REDACTED]')
    ))
    or (new_data is not null and (
      (new_data ? 'verification_token_hash' and (new_data -> 'verification_token_hash') <> 'null'::jsonb and new_data->>'verification_token_hash' is distinct from '[REDACTED]')
      or (new_data ? 'verification_expires_at' and (new_data -> 'verification_expires_at') <> 'null'::jsonb and new_data->>'verification_expires_at' is distinct from '[REDACTED]')
      or (new_data ? 'email' and (new_data -> 'email') <> 'null'::jsonb and new_data->>'email' is distinct from '[REDACTED]')
    ))
  );

-- ============================================================================
-- 3. quotes (impedir auto-aprobación en INSERT/UPDATE + quote_number inmutable) y app_settings
-- ============================================================================

drop policy if exists "Internal team can create quotes" on public.quotes;
create policy "Internal team can create quotes" on public.quotes
  for insert to authenticated
  with check (
    public.is_internal_team()
    and (public.is_admin() or status <> 'approved')
  );

drop policy if exists "Designer can update non-approved quotes" on public.quotes;
create policy "Designer can update non-approved quotes" on public.quotes
  for update to authenticated
  using (public.is_internal_team() and (status <> 'approved' or public.is_admin()))
  with check (
    public.is_internal_team()
    and (public.is_admin() or status <> 'approved')
  );

drop trigger if exists trg_immutable_quote_code on public.quotes;
create trigger trg_immutable_quote_code
  before update on public.quotes
  for each row execute function private.prevent_code_mutation('quote_number');

drop policy if exists "Internal team can insert app_settings" on public.app_settings;
drop policy if exists "Internal team can update app_settings" on public.app_settings;
drop policy if exists "Admin can insert app_settings" on public.app_settings;
drop policy if exists "Admin can update app_settings" on public.app_settings;
drop policy if exists "Admin can delete app_settings" on public.app_settings;

grant select, insert, update, delete on table public.app_settings to authenticated;

create policy "Admin can insert app_settings" on public.app_settings
  for insert to authenticated
  with check (public.is_admin());

create policy "Admin can update app_settings" on public.app_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admin can delete app_settings" on public.app_settings
  for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- 4. Revocación total de schema private.* y ALTER DEFAULT PRIVILEGES
-- ============================================================================

revoke all on schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges for role postgres in schema private
  revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon;

-- ============================================================================
-- 5. Hardening de Storage: erp-documents y user-avatars
-- ============================================================================

update storage.buckets
set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/html'
  ]
where id = 'erp-documents';

drop policy if exists "Internal team can upload erp-documents" on storage.objects;
create policy "Internal team can upload erp-documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'erp-documents'
    and public.is_internal_team()
    and name not like 'quotes/%'
    and (regexp_match(lower(name), '(?:^|/)[^/]+\.([a-z0-9]+)$'))[1] in (
      'png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt'
    )
  );

drop policy if exists "Admin can update erp-documents" on storage.objects;
create policy "Admin can update erp-documents"
  on storage.objects for update to authenticated
  using (bucket_id = 'erp-documents' and public.is_admin())
  with check (
    bucket_id = 'erp-documents'
    and public.is_admin()
    and name not like 'quotes/%'
    and (regexp_match(lower(name), '(?:^|/)[^/]+\.([a-z0-9]+)$'))[1] in (
      'png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt'
    )
  );

update storage.buckets
set public = false
where id = 'user-avatars';

drop policy if exists "Public can view user avatars" on storage.objects;
drop policy if exists "Internal team can view user avatars" on storage.objects;
create policy "Internal team can view user avatars"
  on storage.objects for select to authenticated
  using (bucket_id = 'user-avatars' and public.is_internal_team());
