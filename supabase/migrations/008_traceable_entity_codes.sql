-- Secuencias correlativas para IDs únicos rastreables legibles (junto con UUID PK)
create sequence if not exists public.user_code_seq start 1;
create sequence if not exists public.client_code_seq start 1;
create sequence if not exists public.project_code_seq start 1;
create sequence if not exists public.task_code_seq start 1;

-- 1. Usuarios (USR-0001)
alter table public.profiles
  add column if not exists user_code text;
update public.profiles
  set user_code = 'USR-' || lpad(nextval('public.user_code_seq')::text, 4, '0')
  where user_code is null;
alter table public.profiles
  alter column user_code set default ('USR-' || lpad(nextval('public.user_code_seq')::text, 4, '0')),
  alter column user_code set not null;
create unique index if not exists uq_profiles_user_code on public.profiles(user_code);

-- 2. Clientes (CLI-0001)
alter table public.clients
  add column if not exists client_code text;
update public.clients
  set client_code = 'CLI-' || lpad(nextval('public.client_code_seq')::text, 4, '0')
  where client_code is null;
alter table public.clients
  alter column client_code set default ('CLI-' || lpad(nextval('public.client_code_seq')::text, 4, '0')),
  alter column client_code set not null;
create unique index if not exists uq_clients_client_code on public.clients(client_code);

-- 3. Proyectos (PRY-0001)
alter table public.projects
  add column if not exists project_code text;
update public.projects
  set project_code = 'PRY-' || lpad(nextval('public.project_code_seq')::text, 4, '0')
  where project_code is null;
alter table public.projects
  alter column project_code set default ('PRY-' || lpad(nextval('public.project_code_seq')::text, 4, '0')),
  alter column project_code set not null;
create unique index if not exists uq_projects_project_code on public.projects(project_code);

-- 4. Tareas (TAR-0001)
alter table public.tasks
  add column if not exists task_code text;
update public.tasks
  set task_code = 'TAR-' || lpad(nextval('public.task_code_seq')::text, 4, '0')
  where task_code is null;
alter table public.tasks
  alter column task_code set default ('TAR-' || lpad(nextval('public.task_code_seq')::text, 4, '0')),
  alter column task_code set not null;
create unique index if not exists uq_tasks_task_code on public.tasks(task_code);

-- 5. Garantizar inmutabilidad de códigos rastreables una vez emitidos
create or replace function private.prevent_code_mutation()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_col text := tg_argv[0];
  v_old text;
  v_new text;
begin
  v_old := to_jsonb(old) ->> v_col;
  v_new := to_jsonb(new) ->> v_col;
  if v_old is distinct from v_new then
    raise exception 'Traceable code %.% is immutable (cannot change % to %)', tg_table_name, v_col, v_old, v_new;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_immutable_user_code on public.profiles;
create trigger trg_immutable_user_code
  before update on public.profiles
  for each row execute function private.prevent_code_mutation('user_code');

drop trigger if exists trg_immutable_client_code on public.clients;
create trigger trg_immutable_client_code
  before update on public.clients
  for each row execute function private.prevent_code_mutation('client_code');

drop trigger if exists trg_immutable_project_code on public.projects;
create trigger trg_immutable_project_code
  before update on public.projects
  for each row execute function private.prevent_code_mutation('project_code');

drop trigger if exists trg_immutable_task_code on public.tasks;
create trigger trg_immutable_task_code
  before update on public.tasks
  for each row execute function private.prevent_code_mutation('task_code');

-- 6. Enriquecer audit_logs con el código rastreable legible (record_code)
alter table public.audit_logs
  add column if not exists record_code text;

create index if not exists idx_audit_logs_record_code on public.audit_logs(record_code) where record_code is not null;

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
    v_record_id := coalesce(v_new->>'id', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_new) as k;
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_source := v_old;
    v_record_id := coalesce(v_old->>'id', '');
    select coalesce(array_agg(k), '{}') into v_changed from jsonb_object_keys(v_old) as k;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_source := v_new;
    v_record_id := coalesce(v_new->>'id', v_old->>'id', '');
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
    v_source->>'quote_number'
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
