# Backend Supabase — ERP interno Estudio Vuné (v1)

Documentación viva de la capa de base de datos, seguridad (RLS), Storage, RPCs, `pg_cron`, auditoría histórica y Edge Functions gestionada en Supabase (`ukzgeocagnanjlwzkger`).

## Migraciones aplicadas (`supabase/migrations/`)

1. `001_init_erp_vune.sql`: 12 tablas base (`profiles`, `clients`, `prospects`, `quotes`, `project_templates`, `projects`, `project_stages`, `tasks`, `time_entries`, `documents`, `user_kpis`, `notifications`), secuencia `quote_number_seq`, trigger `on_auth_user_created` (`handle_new_user`) e índices operativos.
2. `002_rls_policies.sql`: función helper `public.is_internal_team()`, RLS habilitado en las 12 tablas y políticas base v1.
3. `003_storage_erp_documents.sql`: bucket privado `erp-documents` (`public = false`) y políticas base en `storage.objects`.
4. `004_harden_security_and_fk_indexes.sql`: revocación de `EXECUTE` en `public.is_internal_team()` para `public`/`anon` (solo `authenticated`) e índices de cobertura sobre las 14 claves foráneas.
5. `005_business_rpcs.sql`: funciones RPC de negocio (`convert_prospect_to_client`, `get_client_hourly_rate_suggestions`, `get_project_profitability`), `security invoker` y restringidas a `authenticated`.
6. `006_pg_cron_workday_alerts.sql`: extensiones `pg_cron` + `pg_net`, función privada `private.dispatch_workday_notifications(p_mode)` y 2 jobs activos de lunes a viernes:
   - `erp_vune_morning_todo`: `0 12 * * 1-5` (09:00 AR) → notificación `morning_todo` (`bell`).
   - `erp_vune_eod_report`: `30 21 * * 1-5` (18:30 AR) → notificación `eod_report` (`both`, dispara pop-up).
7. `007_roles_governance_and_audit_log.sql`: helper `public.is_admin()`, gobernanza `designer` vs `admin` en RLS (presupuestos aprobados y cadena documental bloqueados para `designer`; solo `admin` los modifica o borra; `designer` no puede escalar su rol en `profiles`) + tabla inmutable `public.audit_logs` con triggers `AFTER INSERT/UPDATE/DELETE` en las 11 tablas operativas.
8. `008_traceable_entity_codes.sql`: códigos únicos rastreables e inmutables en base de datos (`profiles.user_code = USR-####`, `clients.client_code = CLI-####`, `projects.project_code = PRY-####`, `tasks.task_code = TAR-####`) con triggers de inmutabilidad y trazabilidad automática en `audit_logs.record_code`.

## Edge Functions desplegadas (`supabase/functions/`)

1. **`daily-workday-alerts`** (`status: ACTIVE`): genera alertas de jornada y envía email EOD vía Resend (activo por defecto por usuario, desactivable en Perfil; requiere configurar `RESEND_API_KEY` y `RESEND_FROM_EMAIL` en Supabase Secrets).
2. **`generate-quote-pdf`** (`status: ACTIVE`, `verify_jwt: true`): genera el documento imprimible Vuné + T&C desde el snapshot inmutable del presupuesto, lo guarda en `erp-documents/quotes/<quote_number>.html`, actualiza `quotes.pdf_url` y `documents`, y devuelve `signed_url` de 1 hora.

## Variables de entorno requeridas para Frontend

Copiar `.env.example` a `.env.local` (ignorado por Git) y configurar únicamente las variables públicas:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Nunca exponer la `service_role` key en el frontend ni versionar `.env.local`.
