-- 022_ticket_comments.sql
-- Comentarios y conversación interna por ticket dentro de la Ticketera.

create table if not exists public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ticket_comments_ticket_created
  on public.ticket_comments(ticket_id, created_at asc);
create index if not exists idx_ticket_comments_created_by
  on public.ticket_comments(created_by);

create or replace function private.ticket_comments_insert_defaults()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.created_at := coalesce(new.created_at, now());
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.ticket_comments_insert_defaults() from public, anon, authenticated;

drop trigger if exists trg_ticket_comments_insert_defaults on public.ticket_comments;
create trigger trg_ticket_comments_insert_defaults
  before insert on public.ticket_comments
  for each row execute function private.ticket_comments_insert_defaults();

drop trigger if exists trg_audit_ticket_comments on public.ticket_comments;
create trigger trg_audit_ticket_comments
  after insert or update or delete on public.ticket_comments
  for each row execute function private.record_audit_log();

alter table public.ticket_comments enable row level security;

revoke all on table public.ticket_comments from public, anon;
grant select, insert, update, delete on table public.ticket_comments to authenticated;
grant all privileges on table public.ticket_comments to service_role;

drop policy if exists "Internal team can read ticket_comments" on public.ticket_comments;
create policy "Internal team can read ticket_comments" on public.ticket_comments
  for select to authenticated
  using (public.is_internal_team());

drop policy if exists "Internal team can insert ticket_comments" on public.ticket_comments;
create policy "Internal team can insert ticket_comments" on public.ticket_comments
  for insert to authenticated
  with check (public.is_internal_team() and (created_by is null or created_by = (select auth.uid())));

drop policy if exists "Author or admin can update ticket_comments" on public.ticket_comments;
create policy "Author or admin can update ticket_comments" on public.ticket_comments
  for update to authenticated
  using (public.is_internal_team() and (created_by = (select auth.uid()) or public.is_admin()))
  with check (public.is_internal_team() and (created_by = (select auth.uid()) or public.is_admin()));

drop policy if exists "Author or admin can delete ticket_comments" on public.ticket_comments;
create policy "Author or admin can delete ticket_comments" on public.ticket_comments
  for delete to authenticated
  using (public.is_internal_team() and (created_by = (select auth.uid()) or public.is_admin()));
