# Backend Supabase — ERP interno Estudio Vuné (v1)

Documentación viva de la capa de base de datos, seguridad (RLS), Storage, RPCs, `pg_cron`, auditoría histórica y Edge Functions gestionada en Supabase (`xdqaupivnwqifdhrppeu`, región `sa-east-1`, São Paulo).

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
9. `009_pg_cron_eod_email_trigger.sql`: función `private.trigger_eod_email_edge_function()` y actualización del job `erp_vune_eod_report` para disparar también el envío EOD cuando `cron_shared_secret` está presente en Vault.
10. `010_user_emails_and_verification.sql`: soporte de múltiples correos por usuario en `public.user_emails` con verificación individual y auditoría.
11. `011_grant_table_and_sequence_privileges.sql`: permisos explícitos sobre tablas, secuencias y funciones del esquema `public` para `authenticated` y `service_role`.
12. `012_profile_customization_bg_and_avatar.sql`: paleta `public.background_colors`, `avatar_url` y bucket `user-avatars`.
13. `013_user_inicio_layout.sql`: persistencia de la pizarra de Inicio por usuario (`profiles.inicio_layout_json`).
14. `014_avatar_background_colors_palette.sql`: actualización de la paleta de 15 colores de avatar con contraste accesible (`text_color`).
15. `015_require_verified_user_for_internal_access.sql`: exige `email_confirmed_at IS NOT NULL` en `public.is_internal_team()` y `public.is_admin()`.
16. `016_limit_user_emails_to_two.sql`: fija el límite de correos por usuario en 2 (1 principal + 1 alternativo).
17. `017_profile_onboarding_state.sql`: persistencia del estado de la guía de primeros pasos (`profiles.onboarding_completed_at`).
18. `018_tickets_settings_and_time_format.sql`: preferencia horaria (`time_format`), configuración compartida (`app_settings`) y módulo inicial de Ticketera (`tickets`).
19. `019_clients_projects_tasks_enhancements.sql`: mejoras en clientes (contacto, límite mensual, color, responsable), proyectos (facturable por defecto, factor, color, papelera), plantillas de monto fijo, subtareas de 1 nivel y etiquetas en `time_entries`.
20. `020_trash_purge_and_limit_alerts.sql`: papelera de proyectos (45 días) con purga programada y alertas automáticas por límite mensual de horas por cliente (50% y 75%).
21. `021_client_drive_folder_url.sql`: enlace opcional a carpeta de Google Drive por cliente (`clients.drive_folder_url`).
22. `022_ticket_comments.sql`: comentarios internos por ticket (`public.ticket_comments`).
23. `023_client_website_url.sql`: enlace web opcional por cliente (`clients.website_url`).
24. `024_ticket_attachments.sql`: adjuntos privados para tickets y comentarios (`public.ticket_attachments`).
25. `025_tickets_jira_workflow.sql`: flujo Jira-light en Ticketera (estados extendidos, responsable, participantes, reproducción de errores, motivos de cierre e historial inmutable).
26. `026_fase1_security_rls_storage.sql`: endurecimiento de Auth/roles (`qa`, `private.approved_team_emails`), `audit_logs` solo para `admin` con redacción en `user_emails`, bloqueo de auto-aprobación e inmutabilidad de `quote_number`, escritura de `app_settings` solo para `admin`, revocación de `private.*` y buckets privados (`erp-documents`, `user-avatars`).
27. `027_decouple_eod_cron_url.sql`: crea `private.runtime_config` (sin acceso para `public`, `anon`, `authenticated`) y actualiza `private.trigger_eod_email_edge_function()` para leer `supabase_url` desde `private.runtime_config` y `cron_shared_secret` desde Vault, evitando URLs hardcodeadas entre entornos y abortando de forma segura si falta alguno.

## Edge Functions desplegadas (`supabase/functions/`)

1. **`daily-workday-alerts`** (`verify_jwt: false`, validada por secreto `x-cron-secret`): genera alertas de jornada y envía email EOD vía Resend (activo por defecto por usuario, desactivable en Perfil; requiere configurar `RESEND_API_KEY` y `RESEND_FROM_EMAIL` en Supabase Secrets).
2. **`generate-quote-pdf`** (`verify_jwt: true`): genera el documento imprimible Vuné + T&C desde el snapshot inmutable del presupuesto, lo guarda en `erp-documents/quotes/<quote_number>.html`, actualiza `quotes.pdf_url` y `documents`, y devuelve `signed_url` de 1 hora (presupuestos `approved` restringidos a `admin`).
3. **`manage-user-emails`** (`verify_jwt: false`): gestiona correos alternativos, verificación y envío de enlaces de acceso/recupero con allowlist estricta de origen.

## Variables de entorno requeridas para Frontend

Copiar `.env.example` a `.env.local` (ignorado por Git) y configurar únicamente las variables públicas:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Nunca exponer la `service_role` key en el frontend ni versionar `.env.local`.
