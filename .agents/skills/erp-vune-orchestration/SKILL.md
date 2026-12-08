---
name: erp-vune-orchestration
description: >-
  Orquestación estratégica y arquitectura del ERP interno de Estudio Vuné (ERP-vune).
  Úsala en cualquier tarea de desarrollo, diseño UI, backend Supabase, automatización o
  coordinación entre Antigravity, Stitch y Codex dentro del repositorio ERP-vune.
---

# ERP Estudio Vuné — Guía de Orquestación y Arquitectura

## Roles y Límites del Equipo Multi-Agente

| Agente / Herramienta | Rol | Responsabilidad | Límite estricto |
| --- | --- | --- | --- |
| **Antigravity** | Gestor estratégico + Backend/DB | Orquesta Stitch y Codex, mantiene migraciones SQL (`supabase/migrations/`), RLS, Storage (`erp-documents`), RPCs, `pg_cron` y Edge Functions vía MCP Supabase, y sincroniza registros en Drive. | No rompe la capa visual de Codex ni expone `service_role`. |
| **Stitch (MCP)** | Explorador visual UI | Genera propuestas iniciales HTML+Tailwind desde wireframes usando el Design System `Estudio Vuné ERP` (`projects/8106487745655608461`, `assets/9643ed4d60f5448fb5c2c3b7f0692d48`). | No arma arquitectura ni lógica JS; sus exports van a `design/stitch/`. |
| **Codex (via `codex-bridge`)** | Desarrollador Frontend | Limpia HTML de Stitch, mantiene `src/styles/vune-tokens.css` y `Shell.js`, programa vistas/servicios en Vite + Tailwind 4 + JS vanilla y conecta el frontend a Supabase. | No edita `supabase/migrations/` ni toca RLS directamente. Siempre envía confirmación al terminar. |

## Estructura Canónica del Repositorio

- `src/` — Frontend (Vite + Tailwind 4 + JS vanilla ES Modules)
  - `components/` (`Shell.js`, `NewTaskModal.js`, modales)
  - `pages/` (`Login.js`, `Inicio.js`, `TiempoDia.js`, `Proyectos.js`, `Clientes.js`, `Calendario.js`, `Presupuestos.js`, `FacturacionReportes.js`)
  - `lib/supabase.js` — Cliente Supabase vía `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (con degradación limpia a modo demo local)
  - `services/` — Acceso a datos desacoplado (`auth`, `clients`, `projects`, `tasks`, `timeEntries`, `notifications`, `quotes`, `documents`, `dataStore`)
  - `styles/vune-tokens.css` — Única fuente de verdad de tokens Vuné
  - `utils/` — `timer.js`, helpers
  - `data/mock-data.js` — Datos de muestra para desarrollo/demo offline
- `supabase/` — Backend gestionado por Antigravity
  - `migrations/` — `001` a `006` (12 tablas, RLS, bucket `erp-documents`, hardening/índices, RPCs de negocio, `pg_cron`)
  - `functions/` — Edge Functions (`daily-workday-alerts`, `generate-quote-pdf`)
- `design/stitch/` — Exportaciones HTML crudas de Stitch (referencia visual)
- `docs/` — `contexto.md`, `backend-supabase.md`, `skills-instaladas.md`, `consultas-pendientes.md`, `vune-identity/`

## Reglas de Negocio Innegociables (v1)

1. **Sin valor hora en Clientes:** Las tarifas viven exclusivamente en `projects` (`billing_type`: `'hourly'` o `'fixed'`).
2. **Valor fijo:** Las horas se registran igual en `time_entries` para medir rentabilidad real (`fixed_amount / horas`), pero no alteran el monto a facturar.
3. **Prospectos separados:** "Cliente rápido" vive en `prospects` y se convierte transaccionalmente a `clients` vía RPC `convert_prospect_to_client`.
4. **Time Tracker en servidor:** `time_entries` usa `started_at` / `ended_at` (`NULL` = cronómetro en vivo).
5. **Privacidad en DB (RLS):** Todas las tablas en `public` tienen RLS habilitado; el bucket `erp-documents` es privado (`public = false`).
6. **Identidad Vuné:** Siempre aplicar la skill `vune-identity` (`#F6F3EC`, `#FFFFFF`, `#F7F7F4`, `#1E1E1E`, acento `#32C8E1`, `Averia Gruesa Libre` solo en `h1`, `Inter` en UI, `JetBrains Mono` con `tabular-nums` en horas/montos).

## Protocolo de Comunicación (`codex-bridge`)

- Hilo principal: `erp-vune-orchestration` | Scope de contexto: `erp-vune`.
- Al cerrar cada tarea, Codex **siempre** actualiza `update_task` a `done` y envía confirmación con archivos modificados y resultado de `npm run build`.
- **Nunca** enviar secretos, contraseñas ni `service_role` keys por `codex-bridge` ni versionar `.env.local`.
