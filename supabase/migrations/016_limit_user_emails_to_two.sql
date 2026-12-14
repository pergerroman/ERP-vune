-- 016_limit_user_emails_to_two.sql
-- Reduce el límite de correos electrónicos por usuario de 3 a 2 (1 principal + 1 alternativo).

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

    if v_count >= 2 then
      raise exception 'Cada usuario puede registrar un máximo de 2 correos electrónicos.';
    end if;
  end if;

  return new;
end;
$$;
