# Arquitectura Técnica — ERP Estudio Vuné

Referencia técnica consolidada sobre el estado verificado del código en `src/` y `supabase/`. Complementa a [backend-supabase.md](../backend-supabase.md) y [arquitectura-correos.md](../arquitectura-correos.md).

## Hechos confirmados vs. Desactualizaciones y Pendientes

- **Hechos confirmados:**
  - **Frontend:** Vite `^6.3.0` (instalado `6.4.6`), Tailwind CSS `^4.1.0` (`@tailwindcss/vite`), JavaScript vanilla ES Modules (`"type": "module"`), `@supabase/supabase-js` `2.120.0` ([package.json](../../package.json)). No existe runner de tests en `package.json`; el build canónico es:
    ```sh
    export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
    ```
  - **Modo 100 % autenticado:** `dataStore.mode() === 'supabase'` y `requireSupabase()` exige `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. `src/data/mock-data.js` es únicamente un contenedor en memoria vacío hasta completar login verificado.
  - **Backend Supabase:** `17` migraciones SQL (`001` a `017`), `3` RPCs de negocio, `2` buckets privados (`erp-documents`, `user-avatars`), `2` jobs `pg_cron` (09:00 y 18:30 AR L–V) y `3` Edge Functions (`daily-workday-alerts`, `generate-quote-pdf`, `manage-user-emails`).
  - **Correos:** `7` plantillas HTML Vuné + `preview.html` en [design/emails/README.md](../../design/emails/README.md), integradas con Supabase Auth y Resend (`estudiovune.com`).
- **Desactualizaciones detectadas en documentación previa (conservada intacta):**
  - [backend-supabase.md](../backend-supabase.md) quedó detenido en la migración `008` y `2` Edge Functions (omite `009`–`017` y `manage-user-emails`).
  - [README.md](../../README.md) todavía menciona un "modo demo" con datos de prueba que ya no existe en `src/`.
- **Propuestas:** configurar un script `test` nativo en `package.json` (p. ej. `node --test`) cuando se incorporen pruebas unitarias de servicios/utilidades.
- **Decisiones pendientes (intocables sin orden explícita):**
  1. Cierre de migración a `sistema.estudiovune.com` (redirección `308` desde `erp-vune.vercel.app`, `Site URL` en Supabase Auth, `ERP_APP_URL` y URLs en Edge Functions/plantillas).
  2. Alta del usuario técnico `admin` en Supabase Auth.
  3. Definición de `CRON_SHARED_SECRET` (Supabase Secrets + Vault `cron_shared_secret`).

---

## 1. Estructura de Frontend (`src/`)

- **Estilos:** [vune-tokens.css](../../src/styles/vune-tokens.css) (única fuente de verdad de tokens Vuné).
- **Componentes (`src/components/`):** `Shell.js` (barra superior + cronómetro global + sidebar responsive), `TaskModal.js` (modal `<dialog>` para tareas), `OnboardingGuide.js`.
- **Páginas (`src/pages/`):** `Login.js`, `Inicio.js`, `TiempoDia.js`, `Proyectos.js`, `Clientes.js`, `Calendario.js`, `Presupuestos.js`, `FacturacionReportes.js`, `PerfilConfig.js`.
- **Utilidades (`src/utils/`) y núcleo (`src/lib/`, `src/data/`):** `errors.js` (mensajes localizados a es-AR), `html.js` (`escapeHtml`), `inicioLayout.js` (grilla 12 columnas), `timer.js`, `lib/supabase.js`, `data/mock-data.js`.

---

## 2. Contratos verificados de los 12 servicios (`src/services/`)

Todas las vistas consumen Supabase a través de `src/services/*.js` (nunca consultan tablas sin pasar por el servicio ni exponen `service_role`).

| Servicio | Responsabilidad y exports verificados | Tablas / Buckets / Edge Functions |
| --- | --- | --- |
| [`dataStore.js`](../../src/services/dataStore.js) | Fachada principal: `mode()` (`'supabase'`), `initialize` / `refresh` → `loadWorkspaceData`; reexporta `auth`, `clients`, `projects`, `tasks`, `timeEntries`, `notifications`. | Orquesta capa de servicios |
| [`auth.js`](../../src/services/auth.js) | `getSession`, `signIn` (Auth + fallback a `manage-user-emails` `sign_in` para correo alternativo verificado), `signOut`, `resetPassword`, `updatePassword`, `getCurrentProfile` / `getInternalProfile`, `updateInternalProfile`, `listInternalProfiles`, `listBackgroundColors` (fallback `DEFAULT_BACKGROUND_COLORS`), `uploadProfileAvatar`, `removeProfileAvatar`, `onAuthStateChange`. | `profiles`, `background_colors`, bucket `user-avatars` (≤ 2 MB JPG/PNG/WebP), `manage-user-emails` |
| [`workspace.js`](../../src/services/workspace.js) | `loadWorkspaceData()` (carga paralela de clientes, proyectos, tareas, entradas, perfiles, notificaciones, prospectos y plantillas; calcula vencidas, carga semanal y calendario e hidrata `mock-data.js`), `mapRemoteTask`, `mapRemoteEntry`. | Múltiples tablas vía servicios |
| [`clients.js`](../../src/services/clients.js) | `listClients`, `createClient`, `updateClient`, `deleteClient`, `listProspects`, `createProspect`, `updateProspect`, `deleteProspect`, `convertProspectToClient` (vía RPC `convert_prospect_to_client`). | `clients`, `prospects`, RPC `convert_prospect_to_client` |
| [`projects.js`](../../src/services/projects.js) | CRUD `projects`, `project_stages`, `project_templates`, `user_kpis`; además `listHistoricalHourlyRates`, `getHourlyRateSuggestions` (RPC) y `getProjectProfitability` (RPC). | `projects`, `project_stages`, `project_templates`, `user_kpis`, RPCs de tarifas y rentabilidad |
| [`tasks.js`](../../src/services/tasks.js) | `listTasks`, `createTask`, `updateTaskStatus`, `updateTask`, `deleteTask`, `listTaskHistory`. | `tasks` |
| [`timeEntries.js`](../../src/services/timeEntries.js) | `listTimeEntries`, `getActiveTimeEntry`, `startTimeEntry` (detiene entrada activa previa e inserta nueva con `ended_at = null`), `createTimeEntry`, `updateTimeEntry`, `stopTimeEntry`, `deleteTimeEntry`. | `time_entries` |
| [`quotes.js`](../../src/services/quotes.js) | `listQuotes`, `getQuote`, `createQuote`, `updateQuote`, `duplicateQuote` (crea copia en `draft` clonando `items_snapshot` y `terms_snapshot`), `generateQuotePdf`. | `quotes`, Edge Function `generate-quote-pdf` |
| [`documents.js`](../../src/services/documents.js) | `listDocuments`, `createDocument`, `updateDocument`, `deleteDocument`, `uploadDocument`, `createDocumentSignedUrl` (expiración default `3600s`). | `documents`, bucket privado `erp-documents` |
| [`notifications.js`](../../src/services/notifications.js) | `listNotifications`, `listEndOfDayPopups`, `markNotificationRead`, `dismissNotification`. | `notifications` |
| [`userEmails.js`](../../src/services/userEmails.js) | `listUserEmails`, `addSecondaryEmail`, `resendEmailVerification`, `removeSecondaryEmail`, `verifySecondaryEmailToken`. | `user_emails`, Edge Function `manage-user-emails` |
| [`auditLogs.js`](../../src/services/auditLogs.js) | `listAuditLogs({ table_name, action, limit })` (lectura filtrada con nombre de actor). | `audit_logs` + `profiles` |

### Invariantes de dominio en servicios y SQL
- **Tarifas solo en `projects`:** `billing_type` (`'hourly'` | `'fixed'`), `hourly_rate` y `fixed_amount` existen únicamente en `projects`; no hay valor hora en `clients`.
- **Prospectos separados:** "Cliente rápido" se guarda en `prospects` y se promueve a `clients` solo vía `convert_prospect_to_client`.

---

## 3. RPCs, Migraciones (`001`–`017`) y Seguridad Supabase

### RPCs verificadas (`005_business_rpcs.sql`)
Todas son `SECURITY INVOKER`, con `search_path = public` y `EXECUTE` concedido únicamente a `authenticated` (revocado a `public` y `anon`):
1. `public.convert_prospect_to_client(p_prospect_id, p_abbreviation, p_tax_id_cuit, p_industry, p_quote_id) -> uuid`
2. `public.get_client_hourly_rate_suggestions(p_client_id) -> table(hourly_rate, currency, last_used_at)`
3. `public.get_project_profitability(p_project_id default null) -> table(project_id, project_name, client_id, billing_type, currency, hourly_rate, fixed_amount, time_limit_hours, total_hours, billable_hours, effective_hourly_rate, estimated_billable_amount, limit_usage_pct)`

### Resumen incremental de migraciones (`001`–`017`)
- **`001`–`008`:** documentadas en [backend-supabase.md](../backend-supabase.md) (12 tablas base, RLS, `erp-documents`, índices FK, 3 RPCs, `pg_cron`, gobernanza `designer`/`admin` + `audit_logs` en 11 tablas, códigos `USR-`/`CLI-`/`PRY-`/`TAR-` + `PRES-AAAA-####`).
- **`009`:** `private.trigger_eod_email_edge_function()` leyendo `cron_shared_secret` desde Vault para disparar `daily-workday-alerts`.
- **`010` y `016`:** tabla `public.user_emails` y trigger `private.enforce_user_emails_rules()` restringiendo a máximo **2 correos por usuario** (1 principal + 1 alternativo verificado).
- **`011`:** `REVOKE ALL` explícito a `anon` sobre tablas y secuencias de `public`; `GRANT` explícito a `authenticated, service_role`.
- **`012` y `014`:** paleta `public.background_colors` (15 colores WCAG AA+) y bucket `user-avatars`.
- **`013` y `017`:** columnas `profiles.inicio_layout_json` y `profiles.onboarding_completed_at`.
- **`015`:** endurecimiento de `public.is_internal_team()` y `public.is_admin()` exigiendo `auth.users.email_confirmed_at IS NOT NULL`.

### Edge Functions desplegadas (`supabase/functions/`)
1. `daily-workday-alerts`: alertas de jornada y envío de reporte EOD vía Resend.
2. `generate-quote-pdf`: genera HTML imprimible Vuné + T&C en `erp-documents/quotes/<quote_number>.html`, actualiza `quotes.pdf_url` y `documents`, y retorna `signed_url`.
3. `manage-user-emails`: alta/verificación de correo secundario y soporte de `sign_in` / `reset_password` con correo alternativo verificado.
