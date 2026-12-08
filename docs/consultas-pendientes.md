# Consultas Pendientes para Definir — ERP Estudio Vuné (v1)

Actualizado: 2026-12-08 (tras despliegue de preview en Vercel, gobernanza de roles, `audit_logs`, códigos rastreables y constructor visual en `#configuracion`).

---

## Decisiones ya resueltas e implementadas
- [x] **Roles (`designer` vs `admin`) + bloqueo en DB (RLS):** Román y Luana como `designer`; cuenta técnica `admin` para presupuestos aprobados, cadena documental y roles (`007_roles_governance_and_audit_log.sql`).
- [x] **Registro histórico de cambios (`audit_logs`):** tabla append-only con triggers en las 11 tablas operativas + visor en `#configuracion`.
- [x] **IDs únicos rastreables e inmutables:** `USR-####`, `CLI-####`, `PRY-####`, `TAR-####` (`008_traceable_entity_codes.sql`).
- [x] **Plantillas de etapas:** arranca vacía, con constructor visual por bloques estilo Notion en `#configuracion`.
- [x] **KPIs personalizables:** constructor 100% visual sin variables técnicas ni código + tarjeta de vista previa con cálculo en vivo.
- [x] **Correo diario de cierre (EOD):** activo por defecto (desactivable por usuario desde Perfil), `pg_cron` 18:30 AR conectado a `daily-workday-alerts` (`009_pg_cron_eod_email_trigger.sql`).
- [x] **Preview en GitHub + Vercel + acceso `demo`/`test`:** publicado en `https://erp-vune.vercel.app`.

---

## Únicos 4 pendientes que requieren tu confirmación/acción

1. **Visibilidad privada en GitHub:** `https://github.com/pergerroman/ERP-vune` figuraba como Público al crearse (sin `.env.local` ni secretos expuestos). Cambiar a **Private** en Settings → Danger Zone → Change visibility.
2. **Alta de los 3 usuarios reales en Supabase Auth:** pasame los emails de:
   - Román (`designer`)
   - Luana (`designer`)
   - Usuario técnico (`admin`)
3. **Activar envío real de correos EOD (18:30 AR):** el flujo y `pg_cron` ya están desplegados; solo falta cargar en Supabase Secrets `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (ej. `erp@estudiovune.com`) y `CRON_SHARED_SECRET` (mismo valor en Supabase Vault bajo `cron_shared_secret`).
4. **Seguridad pendiente (Doc 03 §5 en Drive):** cuando quieras, rotar la contraseña de DB en Supabase Dashboard y borrarla del Google Doc 03.

---

## Definiciones finas opcionales para la próxima iteración (v1.1)
- Alerta de reloj olvidado (ej. aviso automático si un cronómetro supera 4 h / 8 h).
- Bloqueo de edición de horas de días cerrados para `designer` luego de N días.
- Texto legal definitivo de **Términos y Condiciones** por defecto para presupuestos y eventual estado `expired` / fecha `valid_until`.
- Generación de binario `.pdf` server-side (hoy genera HTML imprimible/auto-contenible con estética Vuné guardado en `erp-documents`).
- Dominio propio en Vercel (ej. `erp.estudiovune.com`).
