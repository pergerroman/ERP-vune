# Visión de Producto — ERP Estudio Vuné (v1)

Consolidación del alcance funcional real de la v1 para un estudio de **2 personas** (`Román` y `Luana`), integrando el contexto inicial ([contexto.md](../contexto.md)), el tutorial final implementado ([recorrido-primeros-pasos-final.md](../recorrido-primeros-pasos-final.md)) y el estado de definiciones ([consultas-pendientes.md](../consultas-pendientes.md)).

## Estado de definiciones

- **Hechos confirmados (implementados en repo y BD):**
  - Operación 100 % autenticada con correo confirmado (`email_confirmed_at IS NOT NULL`); sin modo demo ni datos ficticios precargados.
  - Roles operativos y de gobierno: `designer` (Román y Luana) y `admin` (cuenta técnica reservada para saneamiento, presupuestos aprobados, legajo y auditoría).
  - Flujo base implementado: **cliente (o prospecto convertido) → proyecto → tarea → cronómetro / carga manual → reportes**.
  - Códigos únicos rastreables e inmutables en PostgreSQL: `USR-####`, `CLI-####`, `PRY-####`, `TAR-####` y `PRES-AAAA-####`.
  - Módulo de presupuestos con estados `draft`, `sent`, `approved`, `rejected`, snapshot inmutable de ítems/términos (`items_snapshot`, `terms_snapshot`) y generación de documento HTML imprimible Vuné vía `generate-quote-pdf`.
- **Propuestas / backlog v1.1 (no bloqueantes para operación actual):**
  - Alerta automática de cronómetro olvidado (> 4 h / > 8 h).
  - Bloqueo de edición de horas de días cerrados para `designer` luego de *N* días.
  - Conversión binaria `.pdf` server-side en reemplazo o complemento del HTML imprimible actual.
  - Estado `expired` / vigencia `valid_until` en presupuestos.
- **Decisiones pendientes:**
  - Texto legal definitivo de **Términos y Condiciones** por defecto para presupuestos.
  - **3 pendientes técnicos vigentes (intocables sin orden explícita):**
    1. Cierre de migración a `sistema.estudiovune.com` (redirección `308` desde `erp-vune.vercel.app`, `Site URL` en Supabase Auth, secreto `ERP_APP_URL` y URLs en Edge Functions/plantillas).
    2. Alta del usuario técnico `admin` en Supabase Auth.
    3. Definición de `CRON_SHARED_SECRET` (Supabase Secrets + Vault `cron_shared_secret`) para envío EOD automático con `pg_cron`.

---

## 1. Usuarios y permisos (`designer` vs `admin`)

La seguridad y permisos viven en RLS de Postgres (`007_roles_governance_and_audit_log.sql` y `015_require_verified_user_for_internal_access.sql`), nunca solo en la UI:

| Capacidad | `designer` | `admin` |
| --- | --- | --- |
| Gestionar clientes, prospectos, proyectos, etapas, plantillas y tareas | Sí | Sí |
| Registrar y editar sus horas / cronómetro y consultar reportes | Sí | Sí |
| Crear, editar, duplicar y enviar presupuestos en `draft` / `sent` | Sí | Sí |
| Modificar o eliminar presupuestos ya `approved` | Bloqueado | Sí |
| Eliminar registros de la cadena documental (`documents`) | Bloqueado | Sí |
| Escalar su propio rol en `profiles` o alterar `audit_logs` | Bloqueado | Control administrativo (`audit_logs` es append-only) |

---

## 2. Flujo base y módulos v1

1. **Inicio (`#inicio`, `src/pages/Inicio.js`):** tablero personalizable con grilla de 12 columnas (`profiles.inicio_layout_json`), resumen de tareas vencidas/del día, dependencias de clientes, entregas de calendario y KPIs configurables (`user_kpis`). Al primer ingreso abre la guía interactiva de 5 pasos (`OnboardingGuide.js`, documentada en [recorrido-primeros-pasos-final.md](../recorrido-primeros-pasos-final.md)).
2. **Clientes y Prospectos (`#clientes`, `src/pages/Clientes.js`):**
   - `clients` almacena empresas/personas activas (`CLI-####`, CUIT, rubro) **sin** valor hora propio.
   - `prospects` separa contactos comerciales ("Cliente rápido") que pueden recibir presupuestos y convertirse transaccionalmente a cliente mediante la RPC `convert_prospect_to_client`.
3. **Proyectos y Tareas (`#proyectos`, `src/pages/Proyectos.js`, `src/components/TaskModal.js`):**
   - Todo proyecto (`PRY-####`) pertenece a un cliente y define **obligatoriamente** su modalidad en `projects`: `billing_type = 'hourly'` (`hourly_rate`) o `'fixed'` (`fixed_amount`), con límite de horas opcional y plantilla de etapas (`project_stages` / `project_templates`).
   - Las tareas (`TAR-####`) admiten asignado, fechas de inicio/entrega, etiqueta, marca `is_billable`, dependencias (`none` / `client` / `internal`) y subtareas/enlaces.
4. **Tiempo del día y Cronómetro (`#tiempo-dia`, `src/pages/TiempoDia.js`, `src/components/Shell.js`):**
   - Barra superior global con filtro por cliente, alta rápida de tarea y cronómetro persistente en servidor (`time_entries.ended_at IS NULL`). Iniciar una nueva entrada cierra automáticamente cualquier entrada activa previa del usuario.
   - Incluye carga manual por fecha/rango y registro de horas sobre proyectos de valor fijo para calcular rentabilidad real (`fixed_amount / horas`).
5. **Calendario (`#calendario`, `src/pages/Calendario.js`):** vista de hitos y vencimientos filtrable por responsable y proyecto.
6. **Presupuestos (`#presupuestos`, `src/pages/Presupuestos.js`):**
   - Numeración correlativa automática en servidor: **`PRES-AAAA-####`** (`quote_number_seq`).
   - Estados válidos en BD: `draft`, `sent`, `approved`, `rejected`.
   - Duplicación en borrador conservando snapshots (`items_snapshot`, `terms_snapshot`).
   - Emisión documental vía Edge Function `generate-quote-pdf`: genera HTML imprimible con identidad Vuné y T&C en el bucket privado `erp-documents`, registra el documento en `documents` y devuelve URL firmada temporal (`1 h`). *(La v1 no emite facturación fiscal electrónica).*
7. **Facturación y Reportes (`#facturacion-reportes`, `src/pages/FacturacionReportes.js`):**
   - Resumen mensual de horas por cliente/proyecto, monto facturable estimado y rentabilidad real vía RPC `get_project_profitability`, más legajo documental (`erp-documents`).
8. **Perfil y Configuración (`#perfil` / `#configuracion`, `src/pages/PerfilConfig.js`):**
   - Personalización de avatar (`user-avatars`, ≤ 2 MB JPG/PNG/WebP) y paleta de fondo (`background_colors`), horario laboral, opt-out de reporte EOD, gestión de hasta **2 correos por usuario** (`user_emails`), constructor visual de plantillas de etapas y KPIs, visor de `audit_logs` y reapertura de la guía inicial.

---

## 3. Desactualizaciones observadas en documentación previa

Se preservan los archivos históricos sin sobrescribirlos; al leerlos tener en cuenta las siguientes diferencias verificadas en el código actual (ver [architecture/overview.md](../architecture/overview.md) y [ADR-0002](../decisions/0002-modo-solo-supabase-y-codigos-inmutables.md)):

- [contexto.md](../contexto.md) menciona el formato propuesto `PRE-AAAA-####`, un posible uso de Alpine.js y dilemas de "inicio vacío": en la implementación real el formato es **`PRES-AAAA-####`**, el frontend es **JS vanilla ES Modules puro** (sin Alpine.js) y el tutorial final resolvió el recorrido base (`Cliente → Proyecto → Tarea → Tiempo`, con `Prospecto` opcional).
- [consultas-pendientes.md](../consultas-pendientes.md) (2026-12-08) menciona acceso `demo`/`test` en `erp-vune.vercel.app` y una sugerencia previa de dominio `erp.estudiovune.com`: el modo demo fue eliminado por completo y el dominio configurado en Vercel es **`sistema.estudiovune.com`**.
- [design/overview.md](../design/overview.md) y [architecture/overview.md](../architecture/overview.md) completan los detalles técnicos y visuales de esta v1.
