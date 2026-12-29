-- 027_decouple_eod_cron_url.sql
-- Desacopla la URL base de Supabase en el trigger EOD de pg_cron mediante private.runtime_config.

create schema if not exists private;

create table if not exists private.runtime_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

revoke all on table private.runtime_config from public, anon, authenticated;

create or replace function private.trigger_eod_email_edge_function()
returns void
language plpgsql
security definer
set search_path = public, private, extensions, vault
as $$
declare
  v_secret text;
  v_base_url text;
  v_endpoint text;
begin
  select decrypted_secret
    into v_secret
  from vault.decrypted_secrets
  where name = 'cron_shared_secret'
  limit 1;

  if v_secret is null or length(trim(v_secret)) = 0 then
    return;
  end if;

  select value
    into v_base_url
  from private.runtime_config
  where key = 'supabase_url'
  limit 1;

  if v_base_url is null or length(trim(v_base_url)) = 0 then
    return;
  end if;

  v_endpoint := rtrim(trim(v_base_url), '/') || '/functions/v1/daily-workday-alerts';

  perform net.http_post(
    url := v_endpoint,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := jsonb_build_object('mode', 'eod_email_only', 'send_email', true)
  );
end;
$$;

revoke execute on function private.trigger_eod_email_edge_function() from public, anon, authenticated;
grant execute on function private.trigger_eod_email_edge_function() to service_role;
