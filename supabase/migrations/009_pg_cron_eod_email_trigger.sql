-- Trigger HTTP opcional desde pg_cron hacia la Edge Function daily-workday-alerts
-- Lee `cron_shared_secret` de Supabase Vault cuando esté configurado y dispara el envío EOD por correo sin duplicar notificaciones.
create or replace function private.trigger_eod_email_edge_function()
returns void
language plpgsql
security definer
set search_path = public, private, extensions, vault
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'cron_shared_secret'
  limit 1;

  if v_secret is null or length(trim(v_secret)) = 0 then
    -- Sin secreto en Vault todavía: el reporte in-app ya se creó en notifications.
    return;
  end if;

  perform net.http_post(
    url := 'https://ukzgeocagnanjlwzkger.supabase.co/functions/v1/daily-workday-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := jsonb_build_object('mode', 'eod_email_only', 'send_email', true)
  );
end;
$$;

-- Actualizar job de cierre (18:30 AR = 21:30 UTC, L-V) para crear notificación in-app + disparar email EOD
do $$
begin
  perform cron.unschedule('erp_vune_eod_report') where exists (select 1 from cron.job where jobname = 'erp_vune_eod_report');

  perform cron.schedule(
    'erp_vune_eod_report',
    '30 21 * * 1-5',
    $cron$select private.dispatch_workday_notifications('eod_report'); select private.trigger_eod_email_edge_function();$cron$
  );
end;
$$;
