-- 029_fase4_performance_and_indexes.sql
-- Fase 4: endurecimiento de get_project_profitability(uuid) e índices por shape de query / FK.

create or replace function public.get_project_profitability(p_project_id uuid default null)
returns table (
  project_id uuid,
  project_name text,
  client_id uuid,
  billing_type text,
  currency text,
  hourly_rate numeric(12, 2),
  fixed_amount numeric(12, 2),
  time_limit_hours numeric(8, 2),
  total_hours numeric(10, 2),
  billable_hours numeric(10, 2),
  effective_hourly_rate numeric(12, 2),
  estimated_billable_amount numeric(12, 2),
  limit_usage_pct numeric(6, 2)
)
language sql
security invoker
stable
set search_path = public, private
as $$
  with durations as (
    select
      te.project_id,
      coalesce(sum(extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0), 0) as total_h,
      coalesce(sum(case when te.is_billable then extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0 else 0 end), 0) as billable_h
    from public.time_entries te
    join public.projects p on p.id = te.project_id
    where p.deleted_at is null
      and public.is_internal_team()
      and (p_project_id is null or te.project_id = p_project_id)
    group by te.project_id
  )
  select
    p.id as project_id,
    p.name as project_name,
    p.client_id,
    p.billing_type,
    p.currency,
    p.hourly_rate,
    p.fixed_amount,
    p.time_limit_hours,
    round(coalesce(d.total_h, 0)::numeric, 2) as total_hours,
    round(coalesce(d.billable_h, 0)::numeric, 2) as billable_hours,
    case
      when p.billing_type = 'fixed' and coalesce(d.total_h, 0) > 0 then round((coalesce(p.fixed_amount, 0) / d.total_h)::numeric, 2)
      when p.billing_type = 'hourly' then p.hourly_rate
      else null
    end as effective_hourly_rate,
    case
      when p.billing_type = 'fixed' then coalesce(p.fixed_amount, 0)
      else round((coalesce(d.billable_h, 0) * coalesce(p.hourly_rate, 0))::numeric, 2)
    end as estimated_billable_amount,
    case
      when p.time_limit_hours is not null and p.time_limit_hours > 0
        then round(((coalesce(d.total_h, 0) / p.time_limit_hours) * 100.0)::numeric, 2)
      else null
    end as limit_usage_pct
  from public.projects p
  left join durations d on d.project_id = p.id
  where p.deleted_at is null
    and public.is_internal_team()
    and (p_project_id is null or p.id = p_project_id);
$$;

revoke all on function public.get_project_profitability(uuid) from public, anon;
grant execute on function public.get_project_profitability(uuid) to authenticated, service_role;

create index if not exists idx_ticket_activities_actor_id
  on public.ticket_activities(actor_id)
  where actor_id is not null;

create index if not exists idx_time_entries_started_at_desc
  on public.time_entries(started_at desc);

create index if not exists idx_time_entries_user_started
  on public.time_entries(user_id, started_at desc);

create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);

create index if not exists idx_notifications_user_type_created
  on public.notifications(user_id, type, created_at desc);

create index if not exists idx_tasks_project_sort
  on public.tasks(project_id, sort_order asc, created_at desc);

create index if not exists idx_projects_active_created
  on public.projects(created_at desc)
  where deleted_at is null;
