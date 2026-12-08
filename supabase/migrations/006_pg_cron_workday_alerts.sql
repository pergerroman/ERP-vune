-- Extensiones para automatización de alertas de jornada (Flujo 9)
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- Schema privado interno para funciones ejecutadas solo por pg_cron / service_role
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Función ejecutada por pg_cron: genera notificaciones morning_todo y eod_report para cada usuario interno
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
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and (t.due_date = v_today or t.start_date = v_today)
        ), '[]'::jsonb),
        'overdue_tasks', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'project_id', t.project_id, 'due_date', t.due_date, 'status', t.status))
          from public.tasks t
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and t.due_date < v_today
        ), '[]'::jsonb),
        'blocked_tasks', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'dependency_type', t.dependency_type, 'dependency_note', t.dependency_note))
          from public.tasks t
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
          where te.user_id = v_user.id
            and (te.started_at at time zone coalesce(nullif(v_user.timezone, ''), 'America/Argentina/Buenos_Aires'))::date = v_today
        ), 0),
        'has_running_timer', exists (
          select 1 from public.time_entries te where te.user_id = v_user.id and te.ended_at is null
        ),
        'upcoming_due', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'due_date', t.due_date, 'status', t.status))
          from public.tasks t
          where t.assignee_id = v_user.id
            and t.status <> 'done'
            and t.due_date between v_today and (v_today + 2)
        ), '[]'::jsonb),
        'open_without_time_today', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status))
          from public.tasks t
          where t.assignee_id = v_user.id
            and t.status in ('in_progress', 'review')
            and not exists (
              select 1 from public.time_entries te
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

-- Programación pg_cron (Lunes a Viernes, hora Argentina UTC-3):
-- 09:00 AR = 12:00 UTC -> Alerta de inicio de jornada (campanita)
-- 18:30 AR = 21:30 UTC -> Reporte de cierre de jornada (pop-up + campanita)
do $$
begin
  perform cron.unschedule('erp_vune_morning_todo') where exists (select 1 from cron.job where jobname = 'erp_vune_morning_todo');
  perform cron.unschedule('erp_vune_eod_report') where exists (select 1 from cron.job where jobname = 'erp_vune_eod_report');

  perform cron.schedule(
    'erp_vune_morning_todo',
    '0 12 * * 1-5',
    $cron$select private.dispatch_workday_notifications('morning_todo');$cron$
  );

  perform cron.schedule(
    'erp_vune_eod_report',
    '30 21 * * 1-5',
    $cron$select private.dispatch_workday_notifications('eod_report');$cron$
  );
end;
$$;
