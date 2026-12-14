-- Tabla de correos por usuario (hasta 3 correos: 1 principal + hasta 2 alternativos con verificación individual)
create table if not exists public.user_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  is_primary boolean not null default false,
  is_verified boolean not null default false,
  verified_at timestamptz,
  verification_token_hash text,
  verification_expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint user_emails_format check (position('@' in trim(email)) > 1)
);

create unique index if not exists uq_user_emails_email_lower on public.user_emails(lower(trim(email)));
create unique index if not exists uq_user_emails_one_primary on public.user_emails(user_id) where is_primary = true;
create index if not exists idx_user_emails_user_id on public.user_emails(user_id);

-- Normalizar email a minúsculas y exigir máximo 3 correos por usuario
create or replace function private.enforce_user_emails_rules()
returns trigger
language plpgsql
set search_path = public, private
as $$
declare
  v_count integer;
begin
  new.email := lower(trim(new.email));

  if tg_op = 'INSERT' then
    select count(*) into v_count
    from public.user_emails
    where user_id = new.user_id;

    if v_count >= 3 then
      raise exception 'Cada usuario puede registrar un máximo de 3 correos electrónicos.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_user_emails_rules on public.user_emails;
create trigger trg_enforce_user_emails_rules
  before insert or update on public.user_emails
  for each row execute function private.enforce_user_emails_rules();

-- Auditoría histórica sobre user_emails
drop trigger if exists trg_audit_user_emails on public.user_emails;
create trigger trg_audit_user_emails
  after insert or update or delete on public.user_emails
  for each row execute function private.record_audit_log();

-- RLS estricto: el usuario ve y agrega sus correos (no puede auto-verificarse); admin tiene control total
alter table public.user_emails enable row level security;

drop policy if exists "Users read own emails" on public.user_emails;
create policy "Users read own emails" on public.user_emails
  for select to authenticated
  using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users insert unverified secondary email" on public.user_emails;
create policy "Users insert unverified secondary email" on public.user_emails
  for insert to authenticated
  with check (
    ((select auth.uid()) = user_id and is_primary = false and is_verified = false)
    or public.is_admin()
  );

drop policy if exists "Users delete own secondary email" on public.user_emails;
create policy "Users delete own secondary email" on public.user_emails
  for delete to authenticated
  using (
    ((select auth.uid()) = user_id and is_primary = false)
    or public.is_admin()
  );

drop policy if exists "Admin manages all user emails" on public.user_emails;
create policy "Admin manages all user emails" on public.user_emails
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Actualizar handle_new_user para registrar automáticamente el correo principal en user_emails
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

  if new.email is not null and length(trim(new.email)) > 0 then
    insert into public.user_emails (user_id, email, is_primary, is_verified, verified_at)
    values (
      new.id,
      lower(trim(new.email)),
      true,
      (new.email_confirmed_at is not null),
      new.email_confirmed_at
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Sincronizar confirmación del correo principal cuando el usuario acepta la invitación o verifica en Auth
create or replace function private.sync_primary_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.email_confirmed_at is not null and (old.email_confirmed_at is null or old.email is distinct from new.email) then
    update public.user_emails
    set email = lower(trim(new.email)),
        is_verified = true,
        verified_at = new.email_confirmed_at
    where user_id = new.id and is_primary = true;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after update of email, email_confirmed_at on auth.users
  for each row execute function private.sync_primary_email_confirmed();
