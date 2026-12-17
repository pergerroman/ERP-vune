-- 020_trash_purge_and_limit_alerts.sql
-- Papelera de proyectos (45 días), depuración automática con pg_cron, exclusión de eliminados en RPCs/alertas
-- y alertas automáticas por límite mensual de horas por cliente (50% y 75%).

-- 1. RPCs de papelera (soft delete, restauración, purga vencida y borrado definitivo)
create or replace function public.soft_delete_project(p_project_id uuid)
returns public.projects
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
begin
  if not public.is_internal_team() then
    raise exception 'Acceso denegado: solo equipo interno verificado.';
  end if;

  -- Orden obligatorio: marcar el proyecto como eliminado antes de cerrar time_entries abiertos
  -- para evitar alertas espurias de límite mensual sobre un proyecto en eliminación.
  update public.projects
  set deleted_at = now(),
      deleted_by = auth.uid(),
      purge_after = now() + interval '45 days'
  where id = p_project_id
    and deleted_at is null
  returning * into v_project;

  if not found then
    raise exception 'No encontramos el proyecto activo o ya se encuentra en la papelera.';
  end if;

  update public.time_entries
  set ended_at = now()
  where project_id = p_project_id
    and ended_at is null;

  return v_project;
end;
$$;

create or replace function public.restore_project(p_project_id uuid)
returns public.projects
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
  v_existing public.projects%rowtype;
begin
  if not public.is_internal_team() then
    raise exception 'Acceso denegado: solo equipo interno verificado.';
  end if;

  update public.projects
  set deleted_at = null,
      deleted_by = null,
      purge_after = null
  where id = p_project_id
    and deleted_at is not null
    and purge_after > now()
  returning * into v_project;

  if found then
    return v_project;
  end if;

  select * into v_existing
  from public.projects
  where id = p_project_id;

  if not found then
    raise exception 'No encontramos el proyecto indicado.';
  elsif v_existing.deleted_at is null then
    raise exception 'El proyecto ya se encuentra activo.';
  else
    raise exception 'El plazo de 45 días en papelera ya venció; este proyecto no puede restaurarse.';
  end if;
end;
$$;

create or replace function private.purge_expired_projects_internal()
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_purged integer := 0;
begin
  with purged as (
    delete from public.projects
    where deleted_at is not null
      and purge_after <= now()
    returning id
  )
  select count(*)::integer into v_purged from purged;

  return v_purged;
end;
$$;

create or replace function public.purge_expired_projects()
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if not public.is_internal_team() then
    raise exception 'Acceso denegado: solo equipo interno verificado.';
  end if;

  return private.purge_expired_projects_internal();
end;
$$;

create or replace function public.hard_delete_trashed_project(p_project_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_internal_team() then
    raise exception 'Acceso denegado: solo equipo interno verificado.';
  end if;

  delete from public.projects
  where id = p_project_id
    and deleted_at is not null
    and (purge_after <= now() or public.is_admin());

  return found;
end;
$$;

revoke execute on function public.soft_delete_project(uuid) from public, anon;
grant execute on function public.soft_delete_project(uuid) to authenticated, service_role;

revoke execute on function public.restore_project(uuid) from public, anon;
grant execute on function public.restore_project(uuid) to authenticated, service_role;

revoke execute on function private.purge_expired_projects_internal() from public, anon, authenticated;
grant execute on function private.purge_expired_projects_internal() to service_role;

revoke execute on function public.purge_expired_projects() from public, anon;
grant execute on function public.purge_expired_projects() to authenticated, service_role;

revoke execute on function public.hard_delete_trashed_project(uuid) from public, anon;
grant execute on function public.hard_delete_trashed_project(uuid) to authenticated, service_role;

-- Endurecer RLS de public.projects para impedir DELETE directo sobre proyectos activos o papelera vigente por no-admin
drop policy if exists "Internal team full access on projects" on public.projects;
drop policy if exists "Internal team can read projects" on public.projects;
drop policy if exists "Internal team can insert projects" on public.projects;
drop policy if exists "Internal team can update projects" on public.projects;
drop policy if exists "Restricted delete on trashed projects" on public.projects;

create policy "Internal team can read projects" on public.projects
  for select to authenticated
  using (public.is_internal_team());

create policy "Internal team can insert projects" on public.projects
  for insert to authenticated
  with check (public.is_internal_team());

create policy "Internal team can update projects" on public.projects
  for update to authenticated
  using (public.is_internal_team())
  with check (public.is_internal_team());

create policy "Restricted delete on trashed projects" on public.projects
  for delete to authenticated
  using (
    public.is_internal_team()
    and deleted_at is not null
    and (purge_after <= now() or public.is_admin())
  );

-- Programar purga diaria automática a las 03:00 UTC
do $$
begin
  perform cron.unschedule('erp_vune_purge_trashed_projects')
    where exists (select 1 from cron.job where jobname = 'erp_vune_purge_trashed_projects');

  perform cron.schedule(
    'erp_vune_purge_trashed_projects',
    '0 3 * * *',
    $cron$select private.purge_expired_projects_internal();$cron$
  );
end;
$$;

-- 2. Actualizar RPCs y cron de alertas de jornada para excluir proyectos en papelera (deleted_at is not null)
create or replace function public.get_client_hourly_rate_suggestions(p_client_id uuid)
returns table (
  hourly_rate numeric(12, 2),
  currency text,
  last_used_at timestamptz
)
language sql
security invoker
stable
set search_path = public
as $$
  select
    p.hourly_rate,
    p.currency,
    max(p.created_at) as last_used_at
  from public.projects p
  where p.client_id = p_client_id
    and p.deleted_at is null
    and p.billing_type = 'hourly'
    and p.hourly_rate is not null
  group by p.hourly_rate, p.currency
  order by max(p.created_at) desc;
$$;

revoke execute on function public.get_client_hourly_rate_suggestions(uuid) from public, anon;
grant execute on function public.get_client_hourly_rate_suggestions(uuid) to authenticated, service_role;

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
set search_path = public
as $$
  with durations as (
    select
      te.project_id,
      coalesce(sum(extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0), 0) as total_h,
      coalesce(sum(case when te.is_billable then extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0 else 0 end), 0) as billable_h
    from public.time_entries te
    join public.projects p on p.id = te.project_id
    where p.deleted_at is null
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
    and (p_project_id is null or p.id = p_project_id);
$$;

revoke execute on function public.get_project_profitability(uuid) from public, anon;
grant execute on function public.get_project_profitability(uuid) to authenticated, service_role;

create or replace function private.dispatch_workday_notifications(p_mode text)
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user record;
  v_today date;
  v_payload jsonb;
  v_inserted integer := 0;
  v_title text;
  v_display text;
begin
  if p_mode not in ('morning_todo', 'eod_report') then
    raise exception 'Invalid mode: %', p_mode;
  end if;

  for v_user in
    select id, full_name, timezone
    from public.profiles
    where role in ('admin', 'designer')
  loop
    v_today := (now() at time zone coalesce(nullif(v_user.timezone, ''), 'America/Argentina/Buenos_Aires'))::date;

    if p_mode = 'morning_todo' then
      select jsonb_build_object(
        'date', v_today,
        'today_tasks', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'project_id', t.project_id, 'due_date', t.due_date, 'status', t.status))
          from public.tasks t
          join public.projects p on p.id = t.project_id and p.deleted_at is null
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and (t.due_date = v_today or t.start_date = v_today)
        ), '[]'::jsonb),
        'overdue_tasks', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'project_id', t.project_id, 'due_date', t.due_date, 'status', t.status))
          from public.tasks t
          join public.projects p on p.id = t.project_id and p.deleted_at is null
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and t.due_date < v_today
        ), '[]'::jsonb),
        'blocked_tasks', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'dependency_type', t.dependency_type, 'dependency_note', t.dependency_note))
          from public.tasks t
          join public.projects p on p.id = t.project_id and p.deleted_at is null
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and t.dependency_type <> 'none'
        ), '[]'::jsonb)
      ) into v_payload;

      v_title := 'Resumen de jornada · ' || to_char(v_today, 'DD/MM/YYYY');
      v_display := 'bell';
    else
      select jsonb_build_object(
        'date', v_today,
        'hours_logged_today', coalesce((
          select round((sum(extract(epoch from (coalesce(te.ended_at, now()) - te.started_at)) / 3600.0))::numeric, 2)
          from public.time_entries te
          join public.projects p on p.id = te.project_id and p.deleted_at is null
          where te.user_id = v_user.id
            and (te.started_at at time zone coalesce(nullif(v_user.timezone, ''), 'America/Argentina/Buenos_Aires'))::date = v_today
        ), 0),
        'has_running_timer', exists (
          select 1
          from public.time_entries te
          join public.projects p on p.id = te.project_id and p.deleted_at is null
          where te.user_id = v_user.id
            and te.ended_at is null
        ),
        'upcoming_due', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'due_date', t.due_date, 'status', t.status))
          from public.tasks t
          join public.projects p on p.id = t.project_id and p.deleted_at is null
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and t.due_date between v_today and (v_today + 2)
        ), '[]'::jsonb),
        'open_without_time_today', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status))
          from public.tasks t
          join public.projects p on p.id = t.project_id and p.deleted_at is null
          where t.assignee_id = v_user.id
            and t.status in ('in_progress', 'review')
            and not exists (
              select 1
              from public.time_entries te
              join public.projects tp on tp.id = te.project_id and tp.deleted_at is null
              where te.task_id = t.id
                and te.user_id = v_user.id
                and (te.started_at at time zone coalesce(nullif(v_user.timezone, ''), 'America/Argentina/Buenos_Aires'))::date = v_today
            )
        ), '[]'::jsonb)
      ) into v_payload;

      v_title := 'Cierre del día · ' || to_char(v_today, 'DD/MM/YYYY');
      v_display := 'both';
    end if;

    insert into public.notifications (user_id, type, title, payload_json, display_mode)
    values (v_user.id, p_mode, v_title, v_payload, v_display);

    v_inserted := v_inserted + 1;
  end loop;

  return v_inserted;
end;
$$;

revoke execute on function private.dispatch_workday_notifications(text) from public, anon, authenticated;

-- 3. Alertas automáticas por límite mensual de horas de cliente (50% y 75%)
alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in ('morning_todo', 'eod_report', 'timer_alert', 'dependency', 'system', 'client_limit_50', 'client_limit_75'));

alter table public.notifications
  add column if not exists dedupe_key text;

create unique index if not exists uq_notifications_user_dedupe
  on public.notifications(user_id, dedupe_key)
  where dedupe_key is not null;

create or replace function private.evaluate_client_monthly_limit_alerts(
  p_client_id uuid,
  p_ref_time timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_client record;
  v_local_month timestamp;
  v_month_start timestamptz;
  v_month_end timestamptz;
  v_month_key text;
  v_weighted_hours numeric;
  v_pct numeric;
  v_recipient_ids uuid[];
  v_uid uuid;
  v_payload jsonb;
begin
  if p_client_id is null then
    return;
  end if;

  select id, name, abbreviation, monthly_hour_limit, owner_id
  into v_client
  from public.clients
  where id = p_client_id;

  if not found or v_client.monthly_hour_limit is null or v_client.monthly_hour_limit <= 0 then
    return;
  end if;

  v_local_month := date_trunc('month', coalesce(p_ref_time, now()) at time zone 'America/Argentina/Buenos_Aires');
  v_month_start := v_local_month at time zone 'America/Argentina/Buenos_Aires';
  v_month_end := (v_local_month + interval '1 month') at time zone 'America/Argentina/Buenos_Aires';
  v_month_key := to_char(v_local_month, 'YYYY-MM');

  select coalesce(
    sum(
      greatest(0, extract(epoch from (least(coalesce(te.ended_at, now()), v_month_end) - te.started_at)) / 3600.0)
      * coalesce(p.usage_factor, 1.0)
    ),
    0
  )
  into v_weighted_hours
  from public.time_entries te
  join public.projects p on p.id = te.project_id
  where p.client_id = p_client_id
    and p.deleted_at is null
    and te.started_at >= v_month_start
    and te.started_at < v_month_end;

  v_pct := round(((v_weighted_hours / v_client.monthly_hour_limit) * 100.0)::numeric, 2);

  if v_pct < 50 then
    return;
  end if;

  if v_client.owner_id is not null and exists (
    select 1 from public.profiles pr where pr.id = v_client.owner_id and pr.role in ('admin', 'designer')
  ) then
    v_recipient_ids := array[v_client.owner_id];
  else
    select coalesce(array_agg(pr.id), '{}')
    into v_recipient_ids
    from public.profiles pr
    where pr.role in ('admin', 'designer');
  end if;

  if array_length(v_recipient_ids, 1) is null then
    return;
  end if;

  v_payload := jsonb_build_object(
    'client_id', v_client.id,
    'client_name', v_client.name,
    'client_abbreviation', v_client.abbreviation,
    'month', v_month_key,
    'weighted_hours', round(v_weighted_hours::numeric, 2),
    'monthly_hour_limit', v_client.monthly_hour_limit,
    'usage_pct', v_pct
  );

  foreach v_uid in array v_recipient_ids loop
    if v_pct >= 50 then
      insert into public.notifications (user_id, type, title, payload_json, display_mode, dedupe_key)
      values (
        v_uid,
        'client_limit_50',
        'Límite mensual al 50% · ' || v_client.name,
        v_payload || jsonb_build_object('threshold', 50),
        'bell',
        'client_limit_50:' || p_client_id || ':' || v_month_key
      )
      on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
    end if;

    if v_pct >= 75 then
      insert into public.notifications (user_id, type, title, payload_json, display_mode, dedupe_key)
      values (
        v_uid,
        'client_limit_75',
        'Límite mensual al 75% · ' || v_client.name,
        v_payload || jsonb_build_object('threshold', 75),
        'both',
        'client_limit_75:' || p_client_id || ':' || v_month_key
      )
      on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
    end if;
  end loop;
end;
$$;

revoke execute on function private.evaluate_client_monthly_limit_alerts(uuid, timestamptz) from public, anon, authenticated;

create or replace function private.trg_time_entries_limit_alerts()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_old_client_id uuid;
  v_new_client_id uuid;
begin
  if tg_op = 'INSERT' then
    select p.client_id into v_new_client_id
    from public.projects p
    where p.id = new.project_id
      and p.deleted_at is null;

    if v_new_client_id is not null then
      perform private.evaluate_client_monthly_limit_alerts(v_new_client_id, new.started_at);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select p.client_id into v_old_client_id
    from public.projects p
    where p.id = old.project_id
      and p.deleted_at is null;

    if v_old_client_id is not null then
      perform private.evaluate_client_monthly_limit_alerts(v_old_client_id, old.started_at);
    end if;
    return old;
  elsif tg_op = 'UPDATE' then
    select p.client_id into v_old_client_id
    from public.projects p
    where p.id = old.project_id
      and p.deleted_at is null;

    select p.client_id into v_new_client_id
    from public.projects p
    where p.id = new.project_id
      and p.deleted_at is null;

    if v_old_client_id is not null and (
      v_old_client_id is distinct from v_new_client_id
      or date_trunc('month', old.started_at at time zone 'America/Argentina/Buenos_Aires')
         is distinct from date_trunc('month', new.started_at at time zone 'America/Argentina/Buenos_Aires')
    ) then
      perform private.evaluate_client_monthly_limit_alerts(v_old_client_id, old.started_at);
    end if;

    if v_new_client_id is not null then
      perform private.evaluate_client_monthly_limit_alerts(v_new_client_id, new.started_at);
    end if;
    return new;
  end if;

  return null;
end;
$$;

revoke execute on function private.trg_time_entries_limit_alerts() from public, anon, authenticated;

create or replace function private.trg_projects_limit_alerts()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if old.client_id is distinct from new.client_id and old.client_id is not null then
    perform private.evaluate_client_monthly_limit_alerts(old.client_id, now());
  end if;

  if new.deleted_at is null and new.client_id is not null then
    perform private.evaluate_client_monthly_limit_alerts(new.client_id, now());
  end if;

  return new;
end;
$$;

revoke execute on function private.trg_projects_limit_alerts() from public, anon, authenticated;

create or replace function private.trg_clients_limit_alerts()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.monthly_hour_limit is not null
     and new.monthly_hour_limit > 0
     and old.monthly_hour_limit is distinct from new.monthly_hour_limit then
    perform private.evaluate_client_monthly_limit_alerts(new.id, now());
  end if;

  return new;
end;
$$;

revoke execute on function private.trg_clients_limit_alerts() from public, anon, authenticated;

drop trigger if exists trg_time_entries_limit_alerts on public.time_entries;
create trigger trg_time_entries_limit_alerts
  after insert or update or delete on public.time_entries
  for each row execute function private.trg_time_entries_limit_alerts();

drop trigger if exists trg_projects_limit_alerts on public.projects;
create trigger trg_projects_limit_alerts
  after update of usage_factor, deleted_at, client_id on public.projects
  for each row execute function private.trg_projects_limit_alerts();

drop trigger if exists trg_clients_limit_alerts on public.clients;
create trigger trg_clients_limit_alerts
  after update of monthly_hour_limit on public.clients
  for each row execute function private.trg_clients_limit_alerts();
