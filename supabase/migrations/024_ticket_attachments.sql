-- 024_ticket_attachments.sql
-- Adjuntos (capturas de pantalla, imágenes, PDFs y documentos) para tickets de la Ticketera.

create table if not exists public.ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  comment_id uuid references public.ticket_comments(id) on delete cascade,
  file_name text not null check (length(trim(file_name)) > 0),
  file_path text not null unique check (file_path like 'tickets/%'),
  mime_type text not null default 'application/octet-stream',
  file_size bigint not null default 0 check (file_size >= 0 and file_size <= 10485760),
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists idx_ticket_attachments_ticket_created
  on public.ticket_attachments(ticket_id, created_at asc);
create index if not exists idx_ticket_attachments_comment_id
  on public.ticket_attachments(comment_id) where comment_id is not null;
create index if not exists idx_ticket_attachments_uploaded_by
  on public.ticket_attachments(uploaded_by);

create or replace function private.ticket_attachments_insert_defaults()
returns trigger
language plpgsql
set search_path = public, private
as $$
begin
  new.uploaded_by := coalesce(auth.uid(), new.uploaded_by);
  new.created_at := coalesce(new.created_at, now());
  return new;
end;
$$;

revoke execute on function private.ticket_attachments_insert_defaults() from public, anon, authenticated;

drop trigger if exists trg_ticket_attachments_insert_defaults on public.ticket_attachments;
create trigger trg_ticket_attachments_insert_defaults
  before insert on public.ticket_attachments
  for each row execute function private.ticket_attachments_insert_defaults();

drop trigger if exists trg_audit_ticket_attachments on public.ticket_attachments;
create trigger trg_audit_ticket_attachments
  after insert or update or delete on public.ticket_attachments
  for each row execute function private.record_audit_log();

alter table public.ticket_attachments enable row level security;

revoke all on table public.ticket_attachments from public, anon;
grant select, insert, delete on table public.ticket_attachments to authenticated;
grant all privileges on table public.ticket_attachments to service_role;

drop policy if exists "Internal team can read ticket_attachments" on public.ticket_attachments;
create policy "Internal team can read ticket_attachments" on public.ticket_attachments
  for select to authenticated
  using (public.is_internal_team());

drop policy if exists "Internal team can insert ticket_attachments" on public.ticket_attachments;
create policy "Internal team can insert ticket_attachments" on public.ticket_attachments
  for insert to authenticated
  with check (public.is_internal_team() and (uploaded_by is null or uploaded_by = (select auth.uid())));

drop policy if exists "Uploader or admin can delete ticket_attachments" on public.ticket_attachments;
create policy "Uploader or admin can delete ticket_attachments" on public.ticket_attachments
  for delete to authenticated
  using (public.is_internal_team() and (uploaded_by = (select auth.uid()) or public.is_admin()));
