-- 025_tickets_jira_workflow.sql
-- Rediseño Jira-light de la Ticketera: estados extendidos, responsable, participantes,
-- campos de reproducción para errores, motivos de cierre, historial cronológico inmutable y notificaciones.

-- 1. Nuevos campos en public.tickets
alter table public.tickets
  add column if not exists assignee_id uuid references public.profiles(id) on delete set null,
  add column if not exists participant_ids uuid[] not null default '{}',
  add column if not exists resolved_at timestamptz,
  add column if not exists closed_at timestamptz,
  add column if not exists resolution_summary text,
  add column if not exists close_reason text,
  add column if not exists bug_steps text,
  add column if not exists bug_expected text,
  add column if not exists bug_actual text,
  add column if not exists bug_environment text;

create index if not exists idx_tickets_assignee_id on public.tickets(assignee_id);

-- 2. Migrar estados existentes ('planned' -> 'in_progress', 'dismissed' -> 'closed') y actualizar CHECKs
alter table public.tickets drop constraint if exists tickets_status_check;

update public.tickets
set status = 'in_progress'
where status = 'planned';

update public.tickets
set status = 'closed',
    close_reason = coalesce(close_reason, 'wont_do'),
    closed_at = coalesce(closed_at, reviewed_at, updated_at, now())
where status = 'dismissed';

update public.tickets
set resolved_at = coalesce(resolved_at, reviewed_at, updated_at)
where status = 'resolved' and resolved_at is null;

alter table public.tickets
  add constraint tickets_status_check
  check (status in ('open', 'in_review', 'in_progress', 'waiting_response', 'resolved', 'closed'));

alter table public.tickets drop constraint if exists tickets_close_reason_check;
alter table public.tickets
  add constraint tickets_close_reason_check
  check (close_reason is null or close_reason in ('resolved', 'wont_do', 'duplicate', 'other'));

-- 3. Ampliar notifications.type para eventos de ticketera
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('morning_todo', 'eod_report', 'timer_alert', 'dependency', 'system', 'client_limit_50', 'client_limit_75', 'ticket_activity'));

-- 4. Tabla inmutable de actividad cronológica de tickets
create table if not exists public.ticket_activities (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  activity_type text not null check (
    activity_type in (
      'created',
      'status_changed',
      'priority_changed',
      'assignee_changed',
      'participants_changed',
      'attachment_added',
      'resolved',
      'closed',
      'reopened',
      'legacy_review_note'
    )
  ),
  payload_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ticket_activities_ticket_created
  on public.ticket_activities(ticket_id, created_at asc);

alter table public.ticket_activities enable row level security;

revoke all on table public.ticket_activities from public, anon, authenticated;
grant select on table public.ticket_activities to authenticated;
grant all privileges on table public.ticket_activities to service_role;

drop policy if exists "Internal team can read ticket activities" on public.ticket_activities;
create policy "Internal team can read ticket activities" on public.ticket_activities
  for select to authenticated
  using (public.is_internal_team());

-- 5. Backfill inicial de historial y notas de revisión existentes (idempotente)
insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json, created_at)
select
  t.id,
  t.created_by,
  'created',
  jsonb_build_object('ticket_code', t.ticket_code, 'title', t.title),
  t.created_at
from public.tickets t
where not exists (
  select 1 from public.ticket_activities a
  where a.ticket_id = t.id and a.activity_type = 'created'
);

insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json, created_at)
select
  t.id,
  coalesce(t.reviewed_by, t.created_by),
  'legacy_review_note',
  jsonb_build_object('note', t.review_notes),
  coalesce(t.reviewed_at, t.updated_at, t.created_at)
from public.tickets t
where coalesce(trim(t.review_notes), '') <> ''
  and not exists (
    select 1 from public.ticket_activities a
    where a.ticket_id = t.id and a.activity_type = 'legacy_review_note'
  );

-- 6. Actualizar triggers de metadata, historial automático y notificaciones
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

  if new.status = 'resolved' and old.status is distinct from 'resolved' then
    new.resolved_at := coalesce(new.resolved_at, now());
    new.closed_at := null;
  elsif new.status = 'closed' and old.status is distinct from 'closed' then
    new.closed_at := coalesce(new.closed_at, now());
  elsif old.status in ('resolved', 'closed') and new.status in ('open', 'in_review', 'in_progress', 'waiting_response') then
    new.closed_at := null;
    new.close_reason := null;
  end if;

  return new;
end;
$$;

revoke execute on function private.tickets_touch_meta() from public, anon, authenticated;

create or replace function private.record_ticket_insert_activity()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.created_by);
begin
  insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json, created_at)
  values (
    new.id,
    v_actor,
    'created',
    jsonb_build_object('ticket_code', new.ticket_code, 'title', new.title),
    new.created_at
  );

  if new.assignee_id is not null and new.assignee_id is distinct from v_actor then
    insert into public.notifications (user_id, type, title, display_mode, payload_json)
    values (
      new.assignee_id,
      'ticket_activity',
      'Te asignaron ' || new.ticket_code || ': ' || left(new.title, 70),
      'bell',
      jsonb_build_object('ticket_id', new.id, 'ticket_code', new.ticket_code, 'event', 'assigned')
    );
  end if;

  return new;
end;
$$;

revoke execute on function private.record_ticket_insert_activity() from public, anon, authenticated;

drop trigger if exists trg_ticket_insert_activity on public.tickets;
create trigger trg_ticket_insert_activity
  after insert on public.tickets
  for each row execute function private.record_ticket_insert_activity();

create or replace function private.record_ticket_update_activity()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_actor uuid := auth.uid();
  v_recipient uuid;
begin
  if new.status is distinct from old.status then
    if old.status in ('resolved', 'closed') and new.status in ('open', 'in_review', 'in_progress', 'waiting_response') then
      insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
      values (
        new.id,
        v_actor,
        'reopened',
        jsonb_build_object('from', old.status, 'to', new.status, 'summary', coalesce(new.resolution_summary, ''))
      );
    elsif new.status = 'resolved' then
      insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
      values (
        new.id,
        v_actor,
        'resolved',
        jsonb_build_object('from', old.status, 'to', new.status, 'summary', coalesce(new.resolution_summary, ''))
      );
    elsif new.status = 'closed' then
      insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
      values (
        new.id,
        v_actor,
        'closed',
        jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.close_reason, 'summary', coalesce(new.resolution_summary, ''))
      );
    else
      insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
      values (
        new.id,
        v_actor,
        'status_changed',
        jsonb_build_object('from', old.status, 'to', new.status)
      );
    end if;

    for v_recipient in
      select distinct u_id
      from unnest(array_cat(array[new.created_by, new.assignee_id], new.participant_ids)) as u_id
      where u_id is not null and u_id is distinct from v_actor
    loop
      insert into public.notifications (user_id, type, title, display_mode, payload_json)
      values (
        v_recipient,
        'ticket_activity',
        new.ticket_code || ' cambió de estado',
        'bell',
        jsonb_build_object('ticket_id', new.id, 'ticket_code', new.ticket_code, 'event', 'status_changed', 'from', old.status, 'to', new.status)
      );
    end loop;
  end if;

  if new.priority is distinct from old.priority then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
    values (
      new.id,
      v_actor,
      'priority_changed',
      jsonb_build_object('from', old.priority, 'to', new.priority)
    );
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
    values (
      new.id,
      v_actor,
      'assignee_changed',
      jsonb_build_object('from', old.assignee_id, 'to', new.assignee_id)
    );

    if new.assignee_id is not null and new.assignee_id is distinct from v_actor then
      insert into public.notifications (user_id, type, title, display_mode, payload_json)
      values (
        new.assignee_id,
        'ticket_activity',
        'Te asignaron ' || new.ticket_code || ': ' || left(new.title, 70),
        'bell',
        jsonb_build_object('ticket_id', new.id, 'ticket_code', new.ticket_code, 'event', 'assigned')
      );
    end if;
  end if;

  if new.participant_ids is distinct from old.participant_ids then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
    values (
      new.id,
      v_actor,
      'participants_changed',
      jsonb_build_object('participant_ids', new.participant_ids)
    );
  end if;

  return new;
end;
$$;

revoke execute on function private.record_ticket_update_activity() from public, anon, authenticated;

drop trigger if exists trg_ticket_update_activity on public.tickets;
create trigger trg_ticket_update_activity
  after update on public.tickets
  for each row execute function private.record_ticket_update_activity();

create or replace function private.record_ticket_attachment_activity()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
  values (
    new.ticket_id,
    coalesce(auth.uid(), new.uploaded_by),
    'attachment_added',
    jsonb_build_object('file_name', new.file_name, 'mime_type', new.mime_type)
  );
  return new;
end;
$$;

revoke execute on function private.record_ticket_attachment_activity() from public, anon, authenticated;

drop trigger if exists trg_ticket_attachment_activity on public.ticket_attachments;
create trigger trg_ticket_attachment_activity
  after insert on public.ticket_attachments
  for each row execute function private.record_ticket_attachment_activity();

create or replace function private.notify_ticket_comment()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_ticket public.tickets%rowtype;
  v_actor uuid := coalesce(auth.uid(), new.created_by);
  v_recipient uuid;
  v_mentioned uuid[];
begin
  select * into v_ticket from public.tickets where id = new.ticket_id;
  if not found then return new; end if;

  -- Sumar autor como participante si no estaba
  if v_actor is not null and not (v_actor = any(v_ticket.participant_ids)) and v_actor is distinct from v_ticket.created_by then
    update public.tickets
    set participant_ids = array_append(participant_ids, v_actor)
    where id = v_ticket.id;
  end if;

  -- Detectar menciones @Nombre
  select coalesce(array_agg(p.id), '{}')
  into v_mentioned
  from public.profiles p
  where p.id is distinct from v_actor
    and p.full_name is not null
    and position('@' || lower(split_part(p.full_name, ' ', 1)) in lower(new.body)) > 0;

  for v_recipient in
    select distinct u_id
    from unnest(array_cat(array_cat(array[v_ticket.created_by, v_ticket.assignee_id], v_ticket.participant_ids), v_mentioned)) as u_id
    where u_id is not null and u_id is distinct from v_actor
  loop
    insert into public.notifications (user_id, type, title, display_mode, payload_json)
    values (
      v_recipient,
      'ticket_activity',
      case when v_recipient = any(v_mentioned)
        then 'Te mencionaron en ' || v_ticket.ticket_code
        else 'Nuevo comentario en ' || v_ticket.ticket_code
      end,
      'bell',
      jsonb_build_object(
        'ticket_id', v_ticket.id,
        'ticket_code', v_ticket.ticket_code,
        'event', case when v_recipient = any(v_mentioned) then 'mentioned' else 'comment' end,
        'excerpt', left(new.body, 90)
      )
    );
  end loop;

  return new;
end;
$$;

revoke execute on function private.notify_ticket_comment() from public, anon, authenticated;

drop trigger if exists trg_notify_ticket_comment on public.ticket_comments;
create trigger trg_notify_ticket_comment
  after insert on public.ticket_comments
  for each row execute function private.notify_ticket_comment();
