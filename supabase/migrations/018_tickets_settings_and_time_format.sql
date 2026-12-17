-- 018_tickets_settings_and_time_format.sql
-- Agrega preferencia horaria (24h/12h), configuración compartida (app_settings) y Tiquetera interna (tickets).

-- 1. Formato horario en perfiles de usuario (24h por defecto, opción 12h)
alter table public.profiles
  add column if not exists time_format text not null default '24h'
  check (time_format in ('24h', '12h'));

-- 2. Actualizar función de auditoría para tolerar tablas con PK `key` (app_settings) y registrar `ticket_code` / `key`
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

revoke execute on function private.record_audit_log() from public, anon, authenticated;

-- 3. Configuración compartida del estudio (app_settings)
create table if not exists public.app_settings (
  key text primary key,
  value_json jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_settings_updated_by on public.app_settings(updated_by);

insert into public.app_settings (key, value_json)
values ('exchange_rate_usd_ars', '{"rate": null}'::jsonb)
on conflict (key) do nothing;

create or replace function private.touch_app_settings_meta()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

revoke execute on function private.touch_app_settings_meta() from public, anon, authenticated;

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before insert or update on public.app_settings
  for each row execute function private.touch_app_settings_meta();

drop trigger if exists trg_audit_app_settings on public.app_settings;
create trigger trg_audit_app_settings
  after insert or update or delete on public.app_settings
  for each row execute function private.record_audit_log();

alter table public.app_settings enable row level security;

revoke all on table public.app_settings from public, anon;
grant select, insert, update on table public.app_settings to authenticated;
grant all privileges on table public.app_settings to service_role;

drop policy if exists "Internal team can read app_settings" on public.app_settings;
create policy "Internal team can read app_settings" on public.app_settings
  for select to authenticated
  using (public.is_internal_team());

drop policy if exists "Internal team can insert app_settings" on public.app_settings;
create policy "Internal team can insert app_settings" on public.app_settings
  for insert to authenticated
  with check (public.is_internal_team());

drop policy if exists "Internal team can update app_settings" on public.app_settings;
create policy "Internal team can update app_settings" on public.app_settings
  for update to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

-- 4. Tiquetera interna (errores, ideas, sugerencias y omisiones)
create sequence if not exists public.ticket_code_seq start 1;

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_code text unique not null default ('TIQ-' || lpad(nextval('public.ticket_code_seq')::text, 4, '0')),
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  category text not null default 'bug' check (category in ('bug', 'idea', 'suggestion', 'omission')),
  status text not null default 'open' check (status in ('open', 'in_review', 'planned', 'resolved', 'dismissed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
  route_context text,
  review_notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tickets_status_created on public.tickets(status, created_at desc);
create index if not exists idx_tickets_created_by on public.tickets(created_by);
create index if not exists idx_tickets_reviewed_by on public.tickets(reviewed_by);

create or replace function private.tickets_insert_defaults()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.created_at := coalesce(new.created_at, now());
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.tickets_insert_defaults() from public, anon, authenticated;

create or replace function private.tickets_touch_meta()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.created_by := old.created_by;
  new.updated_at := now();
  if new.status is distinct from old.status or new.review_notes is distinct from old.review_notes then
    new.reviewed_by := coalesce(auth.uid(), new.reviewed_by);
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

revoke execute on function private.tickets_touch_meta() from public, anon, authenticated;

drop trigger if exists trg_immutable_ticket_code on public.tickets;
create trigger trg_immutable_ticket_code
  before update on public.tickets
  for each row execute function private.prevent_code_mutation('ticket_code');

drop trigger if exists trg_tickets_insert_defaults on public.tickets;
create trigger trg_tickets_insert_defaults
  before insert on public.tickets
  for each row execute function private.tickets_insert_defaults();

drop trigger if exists trg_tickets_touch_meta on public.tickets;
create trigger trg_tickets_touch_meta
  before update on public.tickets
  for each row execute function private.tickets_touch_meta();

drop trigger if exists trg_audit_tickets on public.tickets;
create trigger trg_audit_tickets
  after insert or update or delete on public.tickets
  for each row execute function private.record_audit_log();

alter table public.tickets enable row level security;

revoke all on table public.tickets from public, anon;
revoke all on sequence public.ticket_code_seq from public, anon;
grant select, insert, update, delete on table public.tickets to authenticated;
grant usage, select on sequence public.ticket_code_seq to authenticated, service_role;
grant all privileges on table public.tickets to service_role;

drop policy if exists "Internal team can read tickets" on public.tickets;
create policy "Internal team can read tickets" on public.tickets
  for select to authenticated
  using (public.is_internal_team());

drop policy if exists "Internal team can insert tickets" on public.tickets;
create policy "Internal team can insert tickets" on public.tickets
  for insert to authenticated
  with check (public.is_internal_team() and (created_by is null or created_by = (select auth.uid())));

drop policy if exists "Internal team can update tickets" on public.tickets;
create policy "Internal team can update tickets" on public.tickets
  for update to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Author or admin can delete tickets" on public.tickets;
create policy "Author or admin can delete tickets" on public.tickets
  for delete to authenticated
  using (public.is_internal_team() and (created_by = (select auth.uid()) or public.is_admin()));
