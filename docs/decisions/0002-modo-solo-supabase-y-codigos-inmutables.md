# ADR-0002: Operación 100 % autenticada en Supabase y códigos inmutables

- **Estado:** Confirmada en código y BD (registro documental 2026-12-17)
- **Contexto:** Documentación temprana ([contexto.md](../contexto.md), [consultas-pendientes.md](../consultas-pendientes.md) y [README.md](../../README.md)) mencionaba un modo demo offline con datos ficticios y el prefijo propuesto `PRE-AAAA-####` para presupuestos. Sin embargo, el código real en `src/` y las `17` migraciones SQL (`001`–`017`) consolidaron un esquema estrictamente autenticado y códigos propios.
- **Alternativas consideradas:**
  1. Mantener un modo demo dual con datos precargados en `src/data/mock-data.js` (descartada en código real por riesgo de fuga de estados falsos y divergencia de lógica respecto a RLS/RPCs).
  2. Editar destructivamente los documentos históricos (descartada para conservar trazabilidad de decisiones previas).
- **Decisión:**
  - Registrar como estado definitivo que `dataStore.mode() === 'supabase'` y `requireSupabase()` exigen sesión real con `auth.users.email_confirmed_at IS NOT NULL` (`015_require_verified_user_for_internal_access.sql`), con `REVOKE ALL` al rol `anon` (`011_grant_table_and_sequence_privileges.sql`). `src/data/mock-data.js` permanece vacío hasta el login verificado.
  - Fijar como códigos únicos rastreables e inmutables en PostgreSQL: `USR-####`, `CLI-####`, `PRY-####`, `TAR-####` (`008_traceable_entity_codes.sql`) y `PRES-AAAA-####` (`001_init_erp_vune.sql`).
  - Documentar las desactualizaciones de `README.md` y `docs/contexto.md` desde [product/overview.md](../product/overview.md) y [architecture/overview.md](../architecture/overview.md) sin borrar los documentos originales.
- **Consecuencias:**
  - **Positivas:** elimina incoherencias entre docs históricas y código de producción, refuerza la regla de cero datos demo y protege el acceso en Postgres/Storage.
  - **Pendientes:** completar el alta del usuario técnico `admin` en Supabase Auth cuando el usuario lo autorice.
