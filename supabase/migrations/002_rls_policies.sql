create or replace function public.is_internal_team()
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
      and role in ('admin', 'designer')
  );
$$;

revoke execute on function public.is_internal_team() from public, anon;
grant execute on function public.is_internal_team() to authenticated;

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.prospects enable row level security;
alter table public.quotes enable row level security;
alter table public.project_templates enable row level security;
alter table public.projects enable row level security;
alter table public.project_stages enable row level security;
alter table public.tasks enable row level security;
alter table public.time_entries enable row level security;
alter table public.documents enable row level security;
alter table public.user_kpis enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Internal team full access on profiles" on public.profiles;
create policy "Internal team full access on profiles" on public.profiles
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on clients" on public.clients;
create policy "Internal team full access on clients" on public.clients
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on prospects" on public.prospects;
create policy "Internal team full access on prospects" on public.prospects
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on quotes" on public.quotes;
create policy "Internal team full access on quotes" on public.quotes
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on project_templates" on public.project_templates;
create policy "Internal team full access on project_templates" on public.project_templates
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on projects" on public.projects;
create policy "Internal team full access on projects" on public.projects
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on project_stages" on public.project_stages;
create policy "Internal team full access on project_stages" on public.project_stages
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on tasks" on public.tasks;
create policy "Internal team full access on tasks" on public.tasks
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on time_entries" on public.time_entries;
create policy "Internal team full access on time_entries" on public.time_entries
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Internal team full access on documents" on public.documents;
create policy "Internal team full access on documents" on public.documents
  for all to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

drop policy if exists "Users manage own KPIs" on public.user_kpis;
create policy "Users manage own KPIs" on public.user_kpis
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own notifications" on public.notifications;
create policy "Users manage own notifications" on public.notifications
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
