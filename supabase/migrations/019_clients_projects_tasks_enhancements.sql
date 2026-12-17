-- 019_clients_projects_tasks_enhancements.sql
-- Mejoras en clientes (contacto, límite mensual, color, responsable), proyectos (facturable por defecto, factor, color, papelera),
-- plantillas (monto fijo sin valor hora), etapas como tareas madre con subtareas de 1 nivel y etiquetas en time_entries.

-- 1. Clientes: contacto, notas, límite mensual de horas, color y responsable
alter table public.clients
  add column if not exists contact_name text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists notes text,
  add column if not exists monthly_hour_limit numeric(8, 2) check (monthly_hour_limit is null or monthly_hour_limit > 0),
  add column if not exists color_hex text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists owner_id uuid references public.profiles(id) on delete set null;

create index if not exists idx_clients_owner_id on public.clients(owner_id);

-- 2. Proyectos: facturable por defecto, factor de consumo, color, responsable y papelera (45 días)
alter table public.projects
  add column if not exists default_billable boolean not null default true,
  add column if not exists usage_factor numeric(5, 2) not null default 1.00 check (usage_factor > 0),
  add column if not exists usage_factor_label text,
  add column if not exists color_hex text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists owner_id uuid references public.profiles(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id) on delete set null,
  add column if not exists purge_after timestamptz;

create index if not exists idx_projects_owner_id on public.projects(owner_id);
create index if not exists idx_projects_deleted_by on public.projects(deleted_by);
create index if not exists idx_projects_deleted_at_active on public.projects(client_id) where deleted_at is null;
create index if not exists idx_projects_purge_after on public.projects(purge_after) where deleted_at is not null;

-- 3. Etapas de proyecto: color identificador
alter table public.project_stages
  add column if not exists color_hex text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$');

-- 4. Plantillas de proyecto: modalidad fixed/hourly, moneda, facturable por defecto y descripción
alter table public.project_templates
  add column if not exists billing_type text not null default 'fixed' check (billing_type in ('hourly', 'fixed')),
  add column if not exists fixed_amount numeric(12, 2),
  add column if not exists hourly_rate numeric(12, 2),
  add column if not exists currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  add column if not exists default_billable boolean not null default true,
  add column if not exists description text;

-- 5. Tareas: jerarquía de 1 nivel (etapa / tarea madre + subtareas), orden y color
alter table public.tasks
  add column if not exists parent_task_id uuid references public.tasks(id) on delete cascade,
  add column if not exists is_stage boolean not null default false,
  add column if not exists sort_order integer not null default 0,
  add column if not exists color_hex text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$');

create index if not exists idx_tasks_parent_task_id on public.tasks(parent_task_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tasks_no_self_parent'
      and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint tasks_no_self_parent check (parent_task_id is null or parent_task_id <> id);
  end if;
end;
$$;

create or replace function private.enforce_tasks_single_level_nesting()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_parent_parent_id uuid;
  v_parent_project_id uuid;
begin
  if new.is_stage and new.parent_task_id is not null then
    raise exception 'Una etapa o tarea madre no puede depender de otra tarea padre.';
  end if;

  if tg_op = 'UPDATE'
     and new.project_id is distinct from old.project_id
     and exists (
       select 1
       from public.tasks child
       where child.parent_task_id = new.id
     ) then
    raise exception 'No se puede cambiar el proyecto de una tarea que tiene subtareas.';
  end if;

  if new.parent_task_id is not null then
    select parent_task_id, project_id
    into v_parent_parent_id, v_parent_project_id
    from public.tasks
    where id = new.parent_task_id;

    if not found then
      raise exception 'La tarea padre indicada no existe.';
    end if;

    if v_parent_project_id is distinct from new.project_id then
      raise exception 'La subtarea debe pertenecer al mismo proyecto que su tarea padre.';
    end if;

    if v_parent_parent_id is not null then
      raise exception 'Solo se permite un nivel de anidamiento (etapa/tarea madre -> subtarea).';
    end if;

    if tg_op = 'UPDATE' and exists (
      select 1
      from public.tasks child
      where child.parent_task_id = new.id
    ) then
      raise exception 'Una tarea con subtareas no puede convertirse en subtarea de otra.';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_tasks_single_level_nesting() from public, anon, authenticated;

drop trigger if exists trg_tasks_single_level_nesting on public.tasks;
create trigger trg_tasks_single_level_nesting
  before insert or update of parent_task_id, is_stage, project_id on public.tasks
  for each row execute function private.enforce_tasks_single_level_nesting();

-- Backfill no destructivo e idempotente: preserva public.project_stages y tasks.stage_id
insert into public.tasks (
  project_id,
  stage_id,
  name,
  status,
  is_stage,
  parent_task_id,
  sort_order,
  color_hex,
  is_billable
)
select
  ps.project_id,
  ps.id,
  ps.name,
  case ps.status
    when 'completed' then 'done'
    when 'in_progress' then 'in_progress'
    else 'todo'
  end,
  true,
  null,
  coalesce(ps.position, 0),
  ps.color_hex,
  coalesce(p.default_billable, true)
from public.project_stages ps
join public.projects p on p.id = ps.project_id
where not exists (
  select 1
  from public.tasks t
  where t.stage_id = ps.id
    and t.is_stage = true
);

update public.tasks child
set parent_task_id = mother.id
from public.tasks mother
where child.stage_id is not null
  and child.is_stage = false
  and child.parent_task_id is null
  and mother.stage_id = child.stage_id
  and mother.project_id = child.project_id
  and mother.is_stage = true
  and mother.id <> child.id
  and not exists (
    select 1
    from public.tasks grandchild
    where grandchild.parent_task_id = child.id
  );

-- 6. Registros de tiempo: etiqueta editable por bloque
alter table public.time_entries
  add column if not exists tag text;
