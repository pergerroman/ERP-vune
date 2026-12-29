# AGENTS.md — Fuente Única de Verdad (`ERP-vune`)

Reglas operativas permanentes para todo agente, subagente o herramienta que trabaje sobre `/Users/pergerroman/Documents/GitHub/ERP-vune`. Idioma de trabajo y documentación: **español (Argentina)**, tono técnico, directo y sin relleno.

## 1. Contexto y alcance real del ERP

- **Producto:** ERP interno de **Estudio Vuné** para un equipo de **2 personas** con roles `designer` y `admin`.
- **Stack verificado:**
  - Frontend: Vite 6 (`^6.3.0`), Tailwind CSS v4 (`@tailwindcss/vite` `^4.1.0`), JavaScript vanilla ES Modules (`"type": "module"`), `@supabase/supabase-js` `2.120.0`.
  - Backend: Supabase Postgres + Auth + Storage + RLS (`17` migraciones en `supabase/migrations/001`–`017`) + `3` Edge Functions (`daily-workday-alerts`, `generate-quote-pdf`, `manage-user-emails`).
  - Correos y referencias UI: plantillas HTML en `design/emails/` (Resend) y vistas Stitch en `design/stitch/`.
- **Modo de operación:** **100% autenticado** (`dataStore.mode() === 'supabase'`, `requireSupabase()` exige credenciales reales). **No existe modo demo ni datos precargados**: `src/data/mock-data.js` funciona únicamente como contenedor en memoria vacío hasta completar login verificado.
- **Build canónico:**
  ```sh
  export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
  ```
  *(Actualmente `package.json` no define un script `test` automatizado; las verificaciones funcionales se ejecutan sobre `npm run build`, scripts reproducibles con Node/ESM y Playwright).*

## 2. Identidad y tokens Vuné

- **Fuente única de verdad en código:** `src/styles/vune-tokens.css` y la skill `.agents/skills/vune-identity/SKILL.md` (más `.agents/skills/vune-erp-ui-patterns/SKILL.md`, recordando que el modal real en `src/components/` es `TaskModal.js` y no existe modo demo).
- **Paleta oficial:**
  - Fondo de aplicación `--vune-cream`: `#F6F3EC` (superficies `#FFFFFF`, sidebar `--vune-warm-white`: `#F7F7F4`).
  - Acento / timer activo / foco `--vune-cyan`: `#32C8E1`.
  - Tinta / acción primaria `--vune-ink`: `#1E1E1E`.
  - Complementarios: `--vune-brown` (`#5B3321`), `--vune-orange` (`#BC5727`), `--vune-green` (`#979E6C`), `--vune-burgundy` (`#A1315B`).
- **Tipografía obligatoria:**
  - `Averia Gruesa Libre` (`--font-display`, `.page-title`): exclusivamente para títulos principales de página (`h1`).
  - `Inter` (`--font-sans`): toda la interfaz, formularios, tablas y botones.
  - `JetBrains Mono` (`--font-mono`, `.tabular-nums`): horas, importes, porcentajes y códigos.
  - Iconografía: `Material Symbols Outlined`.
- **Restricción:** prohibido instalar librerías externas, frameworks UI o modificar el sistema de diseño/tokens sin aprobación explícita del usuario.

## 3. Reglas de negocio y seguridad innegociables

- **Acceso autenticado verificado:** tanto `public.is_internal_team()` como `public.is_admin()` exigen sesión autenticada con `auth.users.email_confirmed_at IS NOT NULL`.
- **Aislamiento de `anon` y RLS:** el rol `anon` no tiene permisos (`REVOKE ALL`) sobre tablas ni secuencias de `public`. Todas las tablas y buckets privados (`erp-documents`, `user-avatars`) operan con RLS estricto.
- **Códigos rastreables inmutables:**
  - Usuarios: `USR-####`
  - Clientes: `CLI-####`
  - Proyectos: `PRY-####`
  - Tareas: `TAR-####`
  - Presupuestos: `PRES-AAAA-####` (`quote_number_seq`, estados `draft`, `sent`, `approved`, `rejected`).
- **Correos por usuario:** máximo **2 correos** en `public.user_emails` (1 principal + 1 alternativo con verificación individual).
- **Tarifas y facturación:** `billing_type` (`hourly` | `fixed`) y las tarifas viven únicamente en `projects`; no existen tarifas por hora en `clients`.
- **Cero datos demo:** prohibido reintroducir datos ficticios, fallbacks offline o inventar clientes, métricas, testimonios o textos institucionales.
- **Secretos prohibidos:** nunca leer, copiar ni exponer `docs/credenciales-correos.local.md`, `.env`, `.env.local`, claves `service_role`, tokens de cPanel o `CRON_SHARED_SECRET` en código, commits, logs o mensajes de `codex-bridge`.
- **3 pendientes técnicos intocables sin orden explícita** (solo reportar estado cuando corresponda):
  1. Cierre de migración a `sistema.estudiovune.com` (redirección `308` desde `erp-vune.vercel.app`, `Site URL` en Supabase Auth, secreto `ERP_APP_URL` y URLs en Edge Functions/plantillas).
  2. Alta del usuario técnico `admin` en Supabase Auth.
  3. Definición de `CRON_SHARED_SECRET` (Supabase Secrets + Vault `cron_shared_secret`) para envío EOD automático con `pg_cron`.

## 4. Disciplina de edición, ahorro de tokens y coordinación multiagente

- **Inspeccionar antes de editar:** leer el archivo objetivo, sus llamadores y los contratos afectados antes de proponer o aplicar cambios.
- **Cambio mínimo completo:** aplicar `.agents/rules/ponytail.md` en toda edición. No hacer refactors no pedidos, abstracciones especulativas ni dejar scripts, estilos o archivos muertos.
- **Activación mínima de subagentes:** seguir la matriz de `docs/agent-workflow.md`. Los ajustes menores los resuelve el agente principal sin invocar especialistas innecesarios.
- **Contratos previos al paralelismo:** antes de paralelizar entre frontend, backend o base de datos, acordar por escrito la firma de servicios (`src/services/*.js`), RPCs y tipos/campos SQL.
- **Propiedad disjunta y cero colisiones:** prohibidas las escrituras simultáneas sobre un mismo archivo. Si trabajan múltiples subagentes en paralelo, asignar archivos disjuntos o aislar con worktrees (`workspace: "share"` o `"branch"`).
- **Puentes externos (`codex-bridge`, Stitch, FreeLLMAPI):**
  - `codex-bridge` se usa en `sandbox: "read-only"` salvo autorización explícita de escritura; toda acción en navegador o dashboards sin API/MCP (cPanel, Supabase Auth) requiere confirmación previa del usuario y cero exposición de credenciales.
  - `FreeLLMAPI` está estrictamente aislado para maquetación personal: prohibido conectarlo al ERP o enviarle código o datos privados.

## 5. Flujo Git/Deploy y triple verificación obligatoria de cierre de hito

- **Acciones irreversibles bloqueadas sin permiso explícito:** nunca ejecutar migraciones destructivas, borrado de datos, `git commit`, `git push` ni deploy a producción (Vercel / Supabase) sin confirmación expresa del usuario.
- **Honestidad de verificación:** nunca afirmar que una prueba, build o chequeo pasó si no se ejecutó en la sesión actual; reportar exactamente qué se comprobó y qué quedó pendiente.
- **Triple verificación obligatoria de cierre de hito:**
  *(Nota de entorno: `/ponytail-review`, `ocr` y `claude-seo` no están instalados nativamente hoy en Antigravity; el flujo ejecutable local obligatorio es el siguiente)*:
  1. **Higiene de código:** revisión con `code-reviewer` + reglas de `.agents/rules/ponytail.md` + skill `erp-quality-review` *(opcional futuro en Codex/CLI cuando el usuario los instale: `/ponytail-review` y `ocr`)*.
  2. **Validación visual y funcional:** ejecutar `npm run build` (con `/usr/local/bin` en `PATH`) + pruebas responsive (`360px` a desktop) con **Playwright** ante cualquier cambio de UI.
  3. **Semántica, accesibilidad y seguridad:** validar con `erp-design-system` + skills globales `a11y-debugging` / `modern-web-guidance` + verificación de RLS, `email_confirmed_at IS NOT NULL`, permisos de `anon` y storage cuando se toque Supabase *(referencia externa opcional de criterios: checklist de `claude-seo`)*.
- **Changelog de producto (`src/data/changelog.js`):**
  - El historial del ERP vive en `src/data/changelog.js` y se sirve en `/changelog` como página standalone `noindex` (sin enlaces desde la interfaz del ERP ni consumo de créditos de LLM en runtime).
  - Al cerrar un hito con cambios visibles para el usuario, todo agente (Antigravity o Codex) debe agregar o actualizar la entrada correspondiente (`novedades`, `mejoras`, `arreglos`) en lenguaje claro orientado al equipo (sin exponer secretos ni nombres de infraestructura interna), describiendo únicamente cambios reales verificados y manteniendo el orden cronológico descendente.

## 6. Referencias operativas

- `docs/agent-workflow.md` — Matriz de decisión por tarea, protocolo multiagente, handoffs (`codex-bridge`, Stitch) y triple verificación.
- `docs/product/overview.md` — Alcance v1, roles (`designer`, `admin`), flujo base (`cliente → proyecto → tarea → cronómetro`), presupuestos y reportes.
- `docs/architecture/overview.md` — Arquitectura real verificada, contratos de los 12 servicios en `src/services/`, migraciones y Edge Functions.
- `docs/design/overview.md` — Sistema de diseño Vuné, tokens, plantillas Stitch y correos.
- Documentación base y decisiones: `docs/backend-supabase.md`, `docs/arquitectura-correos.md`, `docs/skills-instaladas.md`, `docs/decisions/`.
