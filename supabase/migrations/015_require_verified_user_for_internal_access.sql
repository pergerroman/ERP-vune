-- 015_require_verified_user_for_internal_access.sql
-- Refuerza is_internal_team() e is_admin() para exigir explícitamente que el usuario
-- tenga su cuenta verificada en Supabase Auth (email_confirmed_at IS NOT NULL).

create or replace function public.is_internal_team()
returns boolean
language sql
security definer
stable
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and p.role in ('admin', 'designer')
      and u.email_confirmed_at is not null
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and u.email_confirmed_at is not null
  );
$$;

revoke execute on function public.is_internal_team() from public, anon;
grant execute on function public.is_internal_team() to authenticated, service_role;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
