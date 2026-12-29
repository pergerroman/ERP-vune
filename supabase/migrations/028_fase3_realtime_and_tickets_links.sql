-- 028_fase3_realtime_and_tickets_links.sql
-- Fase 3: Publicación Realtime (13 tablas operativas con REPLICA IDENTITY DEFAULT),
-- vinculación opcional en tickets (client_id, project_id, task_id),
-- menciones @Soporte y citas cruzadas (reply_to_comment_id) en ticket_comments.

-- ============================================================================
-- 1. Publicación supabase_realtime (idempotente, solo 13 tablas operativas)
-- ============================================================================
-- Excluye explícitamente audit_logs, user_emails, profiles, app_settings,
-- user_kpis, project_templates y schema private.*.
-- Conserva REPLICA IDENTITY DEFAULT en todas las tablas.

do $$
declare
  v_table text;
  v_realtime_tables text[] := array[
    'clients',
    'prospects',
    'projects',
    'project_stages',
    'tasks',
    'time_entries',
    'quotes',
    'documents',
    'notifications',
    'tickets',
    'ticket_comments',
    'ticket_attachments',
    'ticket_activities'
  ];
begin
  if not exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  foreach v_table in array v_realtime_tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 2. Vinculación opcional y @Soporte en public.tickets
-- ============================================================================

alter table public.tickets
  add column if not exists client_id uuid references public.clients(id) on delete set null,
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists task_id uuid references public.tasks(id) on delete set null,
  add column if not exists support_requested boolean not null default false,
  add column if not exists support_requested_at timestamptz;

create index if not exists idx_tickets_client_id
  on public.tickets(client_id)
  where client_id is not null;

create index if not exists idx_tickets_project_id
  on public.tickets(project_id)
  where project_id is not null;

create index if not exists idx_tickets_task_id
  on public.tickets(task_id)
  where task_id is not null;

create index if not exists idx_tickets_support_requested
  on public.tickets(support_requested, updated_at desc)
  where support_requested = true;

alter table public.ticket_activities drop constraint if exists ticket_activities_activity_type_check;
alter table public.ticket_activities
  add constraint ticket_activities_activity_type_check
  check (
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
      'legacy_review_note',
      'context_changed',
      'support_requested'
    )
  );

create or replace function private.tickets_insert_defaults()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_task_project_id uuid;
  v_project_client_id uuid;
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.created_at := coalesce(new.created_at, now());
  new.updated_at := now();
  new.support_requested := coalesce(new.support_requested, false);

  if new.task_id is not null then
    select t.project_id
      into v_task_project_id
    from public.tasks t
    where t.id = new.task_id;

    if not found then
      raise exception 'La tarea seleccionada no existe.';
    end if;

    if new.project_id is null then
      new.project_id := v_task_project_id;
    elsif new.project_id is distinct from v_task_project_id then
      raise exception 'La tarea seleccionada no pertenece al proyecto indicado.';
    end if;
  end if;

  if new.project_id is not null then
    select p.client_id
      into v_project_client_id
    from public.projects p
    where p.id = new.project_id;

    if not found then
      raise exception 'El proyecto seleccionado no existe.';
    end if;

    if new.client_id is null then
      new.client_id := v_project_client_id;
    elsif new.client_id is distinct from v_project_client_id then
      raise exception 'El proyecto seleccionado no pertenece al cliente indicado.';
    end if;
  end if;

  if (coalesce(new.title, '') || ' ' || coalesce(new.description, '')) ~* '(^|[\s(])@soporte(?=$|[\s.,;:!?)]|$)' then
    new.support_requested := true;
  end if;

  if new.support_requested then
    new.support_requested_at := coalesce(new.support_requested_at, now());
  else
    new.support_requested_at := null;
  end if;

  return new;
end;
$$;

revoke execute on function private.tickets_insert_defaults() from public, anon, authenticated;

create or replace function private.tickets_touch_meta()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_task_project_id uuid;
  v_project_client_id uuid;
begin
  new.created_by := old.created_by;
  new.updated_at := now();
  new.support_requested := coalesce(new.support_requested, false);

  if new.task_id is not null then
    select t.project_id
      into v_task_project_id
    from public.tasks t
    where t.id = new.task_id;

    if not found then
      raise exception 'La tarea seleccionada no existe.';
    end if;

    if new.project_id is null then
      new.project_id := v_task_project_id;
    elsif new.project_id is distinct from v_task_project_id then
      raise exception 'La tarea seleccionada no pertenece al proyecto indicado.';
    end if;
  end if;

  if new.project_id is not null then
    select p.client_id
      into v_project_client_id
    from public.projects p
    where p.id = new.project_id;

    if not found then
      raise exception 'El proyecto seleccionado no existe.';
    end if;

    if new.client_id is null then
      new.client_id := v_project_client_id;
    elsif new.client_id is distinct from v_project_client_id then
      raise exception 'El proyecto seleccionado no pertenece al cliente indicado.';
    end if;
  end if;

  if (new.title is distinct from old.title or new.description is distinct from old.description)
     and (coalesce(new.title, '') || ' ' || coalesce(new.description, '')) ~* '(^|[\s(])@soporte(?=$|[\s.,;:!?)]|$)' then
    new.support_requested := true;
  end if;

  if new.support_requested = true and old.support_requested is distinct from true then
    new.support_requested_at := coalesce(new.support_requested_at, now());
  elsif new.support_requested = false then
    new.support_requested_at := null;
  end if;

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
  v_recipient uuid;
  v_event text;
begin
  insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json, created_at)
  values (
    new.id,
    v_actor,
    'created',
    jsonb_build_object('ticket_code', new.ticket_code, 'title', new.title),
    new.created_at
  );

  if new.support_requested then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json, created_at)
    values (
      new.id,
      v_actor,
      'support_requested',
      jsonb_build_object('requested_at', new.support_requested_at),
      coalesce(new.support_requested_at, new.created_at)
    );
  end if;

  for v_recipient, v_event in
    select distinct on (c.user_id) c.user_id, c.event
    from (
      select p.id as user_id, 'support_mentioned'::text as event, 1 as prio
      from public.profiles p
      join auth.users u on u.id = p.id
      where new.support_requested = true
        and p.role = 'admin'
        and u.email_confirmed_at is not null
        and p.id is distinct from v_actor
      union all
      select new.assignee_id as user_id, 'assigned'::text as event, 2 as prio
      where new.assignee_id is not null
        and new.assignee_id is distinct from v_actor
    ) c
    order by c.user_id, c.prio asc
  loop
    insert into public.notifications (user_id, type, title, display_mode, payload_json)
    values (
      v_recipient,
      'ticket_activity',
      case
        when v_event = 'support_mentioned' then 'Mencionaron a @Soporte en ' || new.ticket_code || ': ' || left(new.title, 70)
        else 'Te asignaron ' || new.ticket_code || ': ' || left(new.title, 70)
      end,
      'bell',
      case
        when v_event = 'support_mentioned' then jsonb_build_object(
          'ticket_id', new.id,
          'ticket_code', new.ticket_code,
          'event', 'support_mentioned',
          'excerpt', left(coalesce(nullif(trim(new.description), ''), new.title), 90)
        )
        else jsonb_build_object(
          'ticket_id', new.id,
          'ticket_code', new.ticket_code,
          'event', 'assigned'
        )
      end
    );
  end loop;

  return new;
end;
$$;

revoke execute on function private.record_ticket_insert_activity() from public, anon, authenticated;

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

  if new.client_id is distinct from old.client_id
     or new.project_id is distinct from old.project_id
     or new.task_id is distinct from old.task_id then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
    values (
      new.id,
      v_actor,
      'context_changed',
      jsonb_build_object('client_id', new.client_id, 'project_id', new.project_id, 'task_id', new.task_id)
    );
  end if;

  if new.support_requested is true and old.support_requested is distinct from true then
    insert into public.ticket_activities (ticket_id, actor_id, activity_type, payload_json)
    values (
      new.id,
      v_actor,
      'support_requested',
      jsonb_build_object('requested_at', new.support_requested_at)
    );
  end if;

  return new;
end;
$$;

revoke execute on function private.record_ticket_update_activity() from public, anon, authenticated;

-- ============================================================================
-- 3. @Soporte y citas cruzadas (reply_to_comment_id) en public.ticket_comments
-- ============================================================================

alter table public.ticket_comments
  add column if not exists reply_to_comment_id uuid references public.ticket_comments(id) on delete set null,
  add column if not exists mention_targets text[] not null default '{}',
  add column if not exists mentions_support boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'ticket_comments_no_self_reply'
      and conrelid = 'public.ticket_comments'::regclass
  ) then
    alter table public.ticket_comments
      add constraint ticket_comments_no_self_reply
      check (reply_to_comment_id is null or reply_to_comment_id <> id);
  end if;
end;
$$;

create index if not exists idx_ticket_comments_reply_to
  on public.ticket_comments(reply_to_comment_id)
  where reply_to_comment_id is not null;

create index if not exists idx_ticket_comments_mentions_support
  on public.ticket_comments(ticket_id, created_at desc)
  where mentions_support = true;

drop trigger if exists trg_ticket_comments_insert_defaults on public.ticket_comments;
drop function if exists private.ticket_comments_insert_defaults();

create or replace function private.ticket_comments_prepare()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_reply_ticket_id uuid;
  v_normalized_targets text[];
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := coalesce(new.created_at, now());
    new.updated_at := now();
  elsif tg_op = 'UPDATE' then
    new.ticket_id := old.ticket_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;

  if new.reply_to_comment_id is not null then
    select c.ticket_id
      into v_reply_ticket_id
    from public.ticket_comments c
    where c.id = new.reply_to_comment_id;

    if not found or v_reply_ticket_id is distinct from new.ticket_id then
      raise exception 'Solo podés citar comentarios del mismo ticket.';
    end if;
  end if;

  new.mentions_support := coalesce(new.mentions_support, false);
  if coalesce(new.body, '') ~* '(^|[\s(])@soporte(?=$|[\s.,;:!?)]|$)' then
    new.mentions_support := true;
  end if;

  select coalesce(array_agg(t.token order by t.first_ord), '{}')
    into v_normalized_targets
  from (
    select lower(trim(x.val)) as token, min(x.ord) as first_ord
    from unnest(coalesce(new.mention_targets, '{}'::text[])) with ordinality as x(val, ord)
    where nullif(trim(x.val), '') is not null
    group by lower(trim(x.val))
  ) t;

  if new.mentions_support and not ('soporte' = any(v_normalized_targets)) then
    v_normalized_targets := array_prepend('soporte'::text, v_normalized_targets);
  end if;

  new.mention_targets := v_normalized_targets;

  return new;
end;
$$;

revoke execute on function private.ticket_comments_prepare() from public, anon, authenticated;

drop trigger if exists trg_ticket_comments_prepare on public.ticket_comments;
create trigger trg_ticket_comments_prepare
  before insert or update on public.ticket_comments
  for each row execute function private.ticket_comments_prepare();

create or replace function private.notify_ticket_comment()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_ticket public.tickets%rowtype;
  v_actor uuid := coalesce(auth.uid(), new.created_by);
  v_need_participant boolean;
  v_mentioned uuid[];
  v_recipient uuid;
  v_event text;
begin
  select * into v_ticket from public.tickets where id = new.ticket_id;
  if not found then return new; end if;

  v_need_participant :=
    v_actor is not null
    and not (v_actor = any(coalesce(v_ticket.participant_ids, '{}'::uuid[])))
    and v_actor is distinct from v_ticket.created_by;

  -- Un único UPDATE sobre public.tickets para que trg_ticket_update_activity
  -- registre participants_changed y support_requested sin duplicar actividades.
  if v_need_participant or new.mentions_support then
    update public.tickets
    set
      participant_ids = case
        when v_need_participant then array_append(coalesce(participant_ids, '{}'::uuid[]), v_actor)
        else participant_ids
      end,
      support_requested = case
        when new.mentions_support then true
        else support_requested
      end,
      support_requested_at = case
        when new.mentions_support then coalesce(support_requested_at, now())
        else support_requested_at
      end,
      updated_at = now()
    where id = v_ticket.id;
  end if;

  -- Detectar menciones @Nombre
  select coalesce(array_agg(p.id), '{}')
    into v_mentioned
  from public.profiles p
  where p.id is distinct from v_actor
    and nullif(trim(split_part(coalesce(p.full_name, ''), ' ', 1)), '') is not null
    and position('@' || lower(split_part(p.full_name, ' ', 1)) in lower(new.body)) > 0;

  -- Precedencia determinista por destinatario: support_mentioned > mentioned > comment
  for v_recipient, v_event in
    select distinct on (c.user_id) c.user_id, c.event
    from (
      select p.id as user_id, 'support_mentioned'::text as event, 1 as prio
      from public.profiles p
      join auth.users u on u.id = p.id
      where new.mentions_support = true
        and p.role = 'admin'
        and u.email_confirmed_at is not null
        and p.id is distinct from v_actor
      union all
      select u_id as user_id, 'mentioned'::text as event, 2 as prio
      from unnest(v_mentioned) as u_id
      where u_id is not null
        and u_id is distinct from v_actor
      union all
      select u_id as user_id, 'comment'::text as event, 3 as prio
      from unnest(array_cat(array[v_ticket.created_by, v_ticket.assignee_id], v_ticket.participant_ids)) as u_id
      where u_id is not null
        and u_id is distinct from v_actor
    ) c
    order by c.user_id, c.prio asc
  loop
    insert into public.notifications (user_id, type, title, display_mode, payload_json)
    values (
      v_recipient,
      'ticket_activity',
      case
        when v_event = 'support_mentioned' then 'Mencionaron a @Soporte en ' || v_ticket.ticket_code
        when v_event = 'mentioned' then 'Te mencionaron en ' || v_ticket.ticket_code
        else 'Nuevo comentario en ' || v_ticket.ticket_code
      end,
      'bell',
      jsonb_build_object(
        'ticket_id', v_ticket.id,
        'ticket_code', v_ticket.ticket_code,
        'comment_id', new.id,
        'event', v_event,
        'excerpt', left(new.body, 90)
      )
    );
  end loop;

  return new;
end;
$$;

revoke execute on function private.notify_ticket_comment() from public, anon, authenticated;
