-- 1. Helper de rol Administrador (exclusivo para acciones críticas y registros cerrados)
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2. Tabla inmutable (append-only) de registro histórico de cambios
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  old_data jsonb,
  new_data jsonb,
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_table_record on public.audit_logs(table_name, record_id, created_at desc);
create index if not exists idx_audit_logs_actor_id on public.audit_logs(actor_id);

alter table public.audit_logs enable row level security;

-- Lectura para equipo interno (sin INSERT/UPDATE/DELETE directos desde el cliente; solo escribe el trigger)
drop policy if exists "Internal team can read audit_logs" on public.audit_logs;
create policy "Internal team can read audit_logs" on public.audit_logs
  for select to authenticated
  using (public.is_internal_team());

-- 3. Función de trigger de auditoría en schema private (no expuesto en API pública)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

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
  v_record_id text;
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
    v_record_id := coalesce(v_new->>'id', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_new) as k;
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_record_id := coalesce(v_old->>'id', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_old) as k;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_record_id := coalesce(v_new->>'id', v_old->>'id', '');
    for v_key in select jsonb_object_keys(v_new)
    loop
      if (v_old -> v_key) is distinct from (v_new -> v_key) then
        v_changed := array_append(v_changed, v_key);
      end if;
    end loop;
    -- Evitar ruido si un UPDATE no cambió ningún campo
    if array_length(v_changed, 1) is null then
      return new;
    end if;
  end if;

  insert into public.audit_logs (
    table_name, record_id, action, actor_id, actor_role, old_data, new_data, changed_fields
  ) values (
    tg_table_name, v_record_id, tg_op, v_actor_id, coalesce(v_actor_role, 'unknown'), v_old, v_new, v_changed
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Adjuntar trigger de auditoría a las 11 tablas operativas
do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'clients', 'prospects', 'quotes', 'project_templates',
    'projects', 'project_stages', 'tasks', 'time_entries', 'documents', 'user_kpis'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists trg_audit_%I on public.%I;', t, t);
    execute format(
      'create trigger trg_audit_%I after insert or update or delete on public.%I for each row execute function private.record_audit_log();',
      t, t
    );
  end loop;
end;
$$;

-- 4. Reglas de gobernanza Admin vs Designer aplicadas a nivel de base de datos

-- 4a. Profiles: designer solo edita su propio perfil y NO puede cambiar su rol; admin gestiona todos
drop policy if exists "Internal team full access on profiles" on public.profiles;
drop policy if exists "Internal team can view profiles" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Admin full access on profiles" on public.profiles;

create policy "Internal team can view profiles" on public.profiles
  for select to authenticated
  using (public.is_internal_team());

create policy "Users can update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and public.is_internal_team())
  with check (
    (select auth.uid()) = id
    and public.is_internal_team()
    and (
      public.is_admin()
      or role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    )
  );

create policy "Admin full access on profiles" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4b. Quotes: presupuestos aprobados quedan bloqueados para designer; solo admin puede editarlos o borrarlos
drop policy if exists "Internal team full access on quotes" on public.quotes;
drop policy if exists "Internal team can read quotes" on public.quotes;
drop policy if exists "Internal team can create quotes" on public.quotes;
drop policy if exists "Designer can update non-approved quotes" on public.quotes;
drop policy if exists "Designer can delete non-approved quotes" on public.quotes;
drop policy if exists "Admin full access on quotes" on public.quotes;

create policy "Internal team can read quotes" on public.quotes
  for select to authenticated
  using (public.is_internal_team());

create policy "Internal team can create quotes" on public.quotes
  for insert to authenticated
  with check (public.is_internal_team());

create policy "Designer can update non-approved quotes" on public.quotes
  for update to authenticated
  using (public.is_internal_team() and (status <> 'approved' or public.is_admin()))
  with check (public.is_internal_team());

create policy "Designer can delete non-approved quotes" on public.quotes
  for delete to authenticated
  using (public.is_internal_team() and (status <> 'approved' or public.is_admin()));

-- 4c. Documents (cadena documental): designer puede ver y subir; solo admin puede modificar metadatos cerrados o borrar
drop policy if exists "Internal team full access on documents" on public.documents;
drop policy if exists "Internal team can read documents" on public.documents;
drop policy if exists "Internal team can upload documents" on public.documents;
drop policy if exists "Admin can update documents" on public.documents;
drop policy if exists "Admin can delete documents" on public.documents;

create policy "Internal team can read documents" on public.documents
  for select to authenticated
  using (public.is_internal_team());

create policy "Internal team can upload documents" on public.documents
  for insert to authenticated
  with check (public.is_internal_team());

create policy "Admin can update documents" on public.documents
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admin can delete documents" on public.documents
  for delete to authenticated
  using (public.is_admin());

-- 4d. Storage erp-documents: designer lee y sube; solo admin sobrescribe o elimina archivos del legajo
drop policy if exists "Internal team can update erp-documents" on storage.objects;
drop policy if exists "Internal team can delete erp-documents" on storage.objects;
drop policy if exists "Admin can update erp-documents" on storage.objects;
drop policy if exists "Admin can delete erp-documents" on storage.objects;

create policy "Admin can update erp-documents"
  on storage.objects for update to authenticated
  using (bucket_id = 'erp-documents' and public.is_admin())
  with check (bucket_id = 'erp-documents' and public.is_admin());

create policy "Admin can delete erp-documents"
  on storage.objects for delete to authenticated
  using (bucket_id = 'erp-documents' and public.is_admin());
