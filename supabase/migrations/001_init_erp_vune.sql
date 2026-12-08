-- 1. PERFILES DE USUARIO (vinculado a Supabase Auth + preferencias de jornada)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'designer' check (role in ('admin', 'designer', 'client', 'provider', 'collaborator')),
  avatar_initials text,
  workday_start_time time not null default '09:00',
  workday_end_time time not null default '18:30',
  timezone text not null default 'America/Argentina/Buenos_Aires',
  email_eod_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- Asegurar columnas de jornada si la tabla profiles ya existía previamente
alter table public.profiles alter column full_name set default '';
alter table public.profiles add column if not exists workday_start_time time not null default '09:00';
alter table public.profiles add column if not exists workday_end_time time not null default '18:30';
alter table public.profiles add column if not exists timezone text not null default 'America/Argentina/Buenos_Aires';
alter table public.profiles add column if not exists email_eod_enabled boolean not null default true;

-- Trigger automático para crear perfil al registrarse o aceptar invitación
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, avatar_initials)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'role', 'designer'),
    upper(left(coalesce(new.raw_user_meta_data->>'full_name', new.email), 2))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. CLIENTES (Base principal activa — sin valor hora base; tarifa vive en proyecto)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  abbreviation text not null,
  tax_id_cuit text,
  industry text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. PROSPECTOS / CLIENTES RÁPIDOS (Base separada para presupuestos y marketing)
create table if not exists public.prospects (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null,
  company_name text,
  email text,
  phone text,
  notes text,
  converted_client_id uuid references public.clients(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 4. PRESUPUESTOS (Numeración correlativa automática + Snapshot inmutable + T&C)
create sequence if not exists public.quote_number_seq start 1;

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text unique not null default (
    'PRES-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.quote_number_seq')::text, 4, '0')
  ),
  client_id uuid references public.clients(id) on delete set null,
  prospect_id uuid references public.prospects(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'rejected')),
  currency text not null default 'ARS',
  items_snapshot jsonb not null default '[]'::jsonb,
  terms_snapshot text not null default '',
  total_amount numeric(12, 2) not null default 0,
  pdf_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint quote_has_recipient check (client_id is not null or prospect_id is not null)
);

-- 5. PLANTILLAS DE ETAPAS DE PROYECTO
create table if not exists public.project_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_stages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. PROYECTOS (Modalidad Valor hora o Valor fijo)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  quote_id uuid references public.quotes(id) on delete set null,
  name text not null,
  abbreviation text not null,
  billing_type text not null default 'hourly' check (billing_type in ('hourly', 'fixed')),
  hourly_rate numeric(12, 2),
  fixed_amount numeric(12, 2),
  currency text not null default 'ARS',
  time_limit_hours numeric(8, 2),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  created_at timestamptz not null default now()
);

-- 7. ETAPAS DE PROYECTO
create table if not exists public.project_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  position integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  created_at timestamptz not null default now()
);

-- 8. TAREAS (Texto libre con historial tipo TMetric)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  stage_id uuid references public.project_stages(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  name text not null,
  start_date date,
  due_date date,
  is_billable boolean not null default true,
  tag text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'blocked', 'done')),
  dependency_type text not null default 'none' check (dependency_type in ('none', 'internal', 'client')),
  dependency_note text,
  links jsonb not null default '[]'::jsonb,
  description text,
  created_at timestamptz not null default now()
);

-- 9. REGISTROS DE TIEMPO (Time Tracker basado en timestamps de servidor)
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references public.tasks(id) on delete set null,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  description text,
  started_at timestamptz not null default now(),
  ended_at timestamptz, -- NULL = cronómetro corriendo en vivo
  is_billable boolean not null default true,
  created_at timestamptz not null default now()
);

-- 10. LEGAJO Y CADENA DOCUMENTAL
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  file_url text not null,
  doc_type text not null check (doc_type in ('invoice', 'receipt', 'contract', 'quote_pdf', 'brief', 'other')),
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  quote_id uuid references public.quotes(id) on delete set null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 11. KPIS PERSONALIZABLES POR USUARIO (Día 0)
create table if not exists public.user_kpis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  metric_key text not null,
  filters_json jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 12. NOTIFICACIONES PERSISTENTES (Campanita inicio del día + Pop-up cierre)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('morning_todo', 'eod_report', 'timer_alert', 'dependency', 'system')),
  title text not null,
  payload_json jsonb not null default '{}'::jsonb,
  display_mode text not null default 'bell' check (display_mode in ('bell', 'popup', 'both')),
  is_read boolean not null default false,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ÍNDICES CLAVE
create index if not exists idx_projects_client_billing on public.projects(client_id, billing_type);
create index if not exists idx_tasks_project_status on public.tasks(project_id, status);
create index if not exists idx_tasks_name_history on public.tasks(name);
create index if not exists idx_time_entries_user_active on public.time_entries(user_id) where ended_at is null;
create index if not exists idx_time_entries_project on public.time_entries(project_id, started_at desc);
create index if not exists idx_notifications_user_unread on public.notifications(user_id, created_at desc) where is_read = false;
