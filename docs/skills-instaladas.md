# Registro de Skills Instaladas — ERP Estudio Vuné

Fecha de actualización: 2026-12-08  
Repositorio local: `/Users/pergerroman/Documents/GitHub/ERP-vune/.agents/skills/`

## 1. Skills de Workspace (`.agents/skills/`) — versionadas con el proyecto

| Skill | Ruta local | Origen | Propósito en ERP-vune |
| --- | --- | --- | --- |
| **`vune-identity`** | `.agents/skills/vune-identity/SKILL.md` | Instalada desde `vune-identity-skill.zip` (Estudio Vuné) | Fuente de verdad de identidad visual, voz, paleta, tipografía y assets oficiales de Estudio Vuné. |
| **`erp-vune-orchestration`** | `.agents/skills/erp-vune-orchestration/SKILL.md` | Creada a medida para el proyecto | Define roles y límites entre Antigravity, Stitch y Codex, estructura canónica del repo, reglas de negocio v1 y protocolo obligatorio de confirmación vía `codex-bridge`. |
| **`vune-erp-ui-patterns`** | `.agents/skills/vune-erp-ui-patterns/SKILL.md` | Creada a medida para el proyecto | Patrones de conversión Stitch → JS vanilla + Tailwind v4, tokens Vuné, prevención de XSS (`escapeHtml`), accesibilidad `<dialog>`/ARIA y degradación limpia Supabase/demo. |
| **`supabase`** | `.agents/skills/supabase/SKILL.md` | `supabase/agent-skills` (`skills-lock.json`) | Mejores prácticas de Supabase (Auth, RLS, Storage, Edge Functions, MCP, checklist de seguridad). |
| **`supabase-postgres-best-practices`** | `.agents/skills/supabase-postgres-best-practices/SKILL.md` | `supabase/agent-skills` (`skills-lock.json`) | Optimización PostgreSQL: diseño de esquema, índices FK/parciales, RLS `initplan`, seguridad y rendimiento. |

## 2. Skills Globales / Plugins Activos en Antigravity usados por este proyecto

| Skill / Plugin | Rol en el flujo ERP-vune |
| --- | --- |
| **`codex-bridge`** (plugin + MCP) | Comunicación bidireccional con Codex (hilo `erp-vune-orchestration`, contexto compartido `scope: "erp-vune"`, tablero de tareas y `ask_codex`). |
| **`stitch`** (MCP global en `~/.gemini/config/mcp_config.json`) | Generación de pantallas UI desde wireframes usando el Design System `Estudio Vuné ERP`. |
| **`supabase`** (plugin + MCP) | Ejecución de migraciones SQL, advisors de seguridad/rendimiento, Storage y despliegue de Edge Functions. |
| **`gdrive` / `gdocs`** (plugins Google Workspace) | Lectura de documentación viva (`01`, `02`, `03`, wireframes y SVGs) y sincronización de registros en Google Drive. |
| **`a11y-debugging` / `chrome-devtools`** (plugin Chrome DevTools) | Auditoría de accesibilidad, rendimiento y debugging visual del ERP en navegador. |
