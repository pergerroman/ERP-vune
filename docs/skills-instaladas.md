# Registro de Skills Instaladas — ERP Estudio Vuné

Fecha de actualización inicial: 2026-12-08  
Última actualización aditiva: 2026-12-17  
Repositorio local: `/Users/pergerroman/Documents/GitHub/ERP-vune/.agents/skills/`

## 1. Skills de Workspace (`.agents/skills/`) — versionadas con el proyecto

| Skill | Ruta local | Origen | Propósito en ERP-vune |
| --- | --- | --- | --- |
| **`vune-identity`** | [`.agents/skills/vune-identity/SKILL.md`](../.agents/skills/vune-identity/SKILL.md) | Instalada desde `vune-identity-skill.zip` (Estudio Vuné) | Fuente de verdad de identidad visual, voz, paleta, tipografía y assets oficiales de Estudio Vuné. |
| **`erp-vune-orchestration`** | [`.agents/skills/erp-vune-orchestration/SKILL.md`](../.agents/skills/erp-vune-orchestration/SKILL.md) | Creada a medida para el proyecto | Define roles y límites entre Antigravity, Stitch y Codex, estructura canónica del repo, reglas de negocio v1 y protocolo obligatorio de confirmación vía `codex-bridge`. |
| **`vune-erp-ui-patterns`** | [`.agents/skills/vune-erp-ui-patterns/SKILL.md`](../.agents/skills/vune-erp-ui-patterns/SKILL.md) | Creada a medida para el proyecto | Patrones de conversión Stitch → JS vanilla + Tailwind v4, tokens Vuné, prevención de XSS (`escapeHtml`), accesibilidad `<dialog>`/ARIA y degradación limpia Supabase/demo. |
| **`supabase`** | [`.agents/skills/supabase/SKILL.md`](../.agents/skills/supabase/SKILL.md) | `supabase/agent-skills` (`skills-lock.json`) | Mejores prácticas de Supabase (Auth, RLS, Storage, Edge Functions, MCP, checklist de seguridad). |
| **`supabase-postgres-best-practices`** | [`.agents/skills/supabase-postgres-best-practices/SKILL.md`](../.agents/skills/supabase-postgres-best-practices/SKILL.md) | `supabase/agent-skills` (`skills-lock.json`) | Optimización PostgreSQL: diseño de esquema, índices FK/parciales, RLS `initplan`, seguridad y rendimiento. |
| **`erp-feature-development`** *(nueva 2026-12-17)* | [`.agents/skills/erp-feature-development/SKILL.md`](../.agents/skills/erp-feature-development/SKILL.md) | Creada a medida para `ERP-vune` | Orquesta el desarrollo punta a punta de funcionalidades desde requisitos y contratos hasta `npm run build` y revisión independiente. |
| **`erp-quality-review`** *(nueva 2026-12-17)* | [`.agents/skills/erp-quality-review/SKILL.md`](../.agents/skills/erp-quality-review/SKILL.md) | Creada a medida para `ERP-vune` | Auditoría pre-entrega de solo lectura: alcance, casos borde, RLS/Storage, consola/red, `npm run build` y triple verificación por gravedad. |
| **`erp-design-system`** *(nueva 2026-12-17)* | [`.agents/skills/erp-design-system/SKILL.md`](../.agents/skills/erp-design-system/SKILL.md) | Creada a medida para `ERP-vune` | Audita y garantiza consistencia con `src/styles/vune-tokens.css`, jerarquía tipográfica, WCAG AA+, foco/teclado y responsive (`360px` a desktop). |
| **`erp-debugging`** *(nueva 2026-12-17)* | [`.agents/skills/erp-debugging/SKILL.md`](../.agents/skills/erp-debugging/SKILL.md) | Creada a medida para `ERP-vune` | Investigación sistemática de bugs: reproducción con evidencia, causa raíz, hipótesis verificable, parche mínimo (`ponytail`) y regresión. |
| **`erp-test-driven-development`** *(nueva 2026-12-17)* | [`.agents/skills/erp-test-driven-development/SKILL.md`](../.agents/skills/erp-test-driven-development/SKILL.md) | Creada a medida para `ERP-vune` | Ciclo rojo → verde → refactor usando `node:test`, scripts JS/ESM o Playwright sin agregar dependencias externas no aprobadas. |

## 2. Skills Globales / Plugins Activos en Antigravity usados por este proyecto

| Skill / Plugin | Rol en el flujo ERP-vune |
| --- | --- |
| **`codex-bridge`** (plugin + MCP) | Comunicación bidireccional con Codex (hilo `erp-vune-orchestration`, contexto compartido `scope: "erp-vune"`, tablero de tareas y `ask_codex`). |
| **`stitch`** (MCP global en `~/.gemini/config/mcp_config.json`) | Generación de pantallas UI desde wireframes usando el Design System `Estudio Vuné ERP`. |
| **`supabase`** (plugin + MCP) | Ejecución de migraciones SQL, advisors de seguridad/rendimiento, Storage y despliegue de Edge Functions. |
| **`gdrive` / `gdocs`** (plugins Google Workspace) | Lectura de documentación viva (`01`, `02`, `03`, wireframes y SVGs) y sincronización de registros en Google Drive. |
| **`a11y-debugging` / `chrome-devtools`** (plugin Chrome DevTools) | Auditoría de accesibilidad, rendimiento y debugging visual del ERP en navegador. |
| **`modern-web-guidance` / `vercel-plugin` / `resend`** *(activos en plugins)* | Guías web modernas (`modern-web-guidance`), deploys/variables en Vercel y envío transaccional vía Resend. |

*(Hecho confirmado: las skills globales `impeccable`, `frontend-design` y `web-design-guidelines` **no** están instaladas en `.agents/skills/` ni en `~/.gemini/`).*

---

## 3. Auditoría de solapamientos y seguridad (`.agents/skills/` — 2026-12-17)

Ejecutada en vivo con `reach` (`skill-reach 0.1.0`) y `skillspector` (`2.14.0`, modo `--no-llm`) sobre las `10` skills del workspace:

- **`reach lint .agents/skills/`:** `0` errores, `0` warnings y `2` `INFO` (`lockfile-drift` en `supabase` y `supabase-postgres-best-practices` respecto a `skills-lock.json`).
- **`reach overlap .agents/skills/`:** solapamiento léxico máximo de `0.31` (`erp-design-system` vs `vune-erp-ui-patterns`) y `0.30` (`supabase-postgres-best-practices` vs `supabase`); el resto entre `0.13` y `0.28`. Fronteras limpias:
  - **Diseño (`vune-identity` vs `vune-erp-ui-patterns` vs `erp-design-system`):** `vune-identity` define la marca; `vune-erp-ui-patterns` define conversión Stitch → JS vanilla (`Shell.js`, `escapeHtml()`, `<dialog>`); `erp-design-system` aporta el checklist operativo de auditoría UI/a11y/responsive (`360px` a desktop) sobre `src/styles/vune-tokens.css`.
  - **Orquestación y entrega (`erp-vune-orchestration` vs `erp-feature-development`):** `erp-vune-orchestration` fija arquitectura de puentes externos e invariantes v1 *(conserva referencias históricas a modo demo y `NewTaskModal.js` aclaradas en [AGENTS.md](../AGENTS.md), [product/overview.md](product/overview.md) y [design/overview.md](design/overview.md))*; `erp-feature-development` guía el ciclo punta a punta por feature.
  - **Datos (`supabase` vs `supabase-postgres-best-practices`):** plataforma completa vs. ingeniería SQL/Postgres pura.
  - **Reglas permanentes vs skills:** [`.agents/rules/ponytail.md`](../.agents/rules/ponytail.md) rige diff mínimo en toda edición; `erp-debugging` y `erp-test-driven-development` orquestan diagnóstico y verificación.
- **`skillspector scan <skill> --no-llm` (individual sobre las 10 skills):**
  - `7/10` skills con `0` hallazgos (`score: 0`, `LOW`): `erp-debugging`, `erp-feature-development`, `erp-quality-review`, `erp-test-driven-development`, `erp-vune-orchestration`, `supabase-postgres-best-practices`, `vune-erp-ui-patterns`.
  - `3/10` skills con falsos positivos estáticos (`--no-llm`, sin riesgo ejecutable): `erp-design-system` (`LOW`, `2 MEDIUM` por citar rutas `.agents/skills/` en línea 17), `vune-identity` (`LOW`, `1 HIGH` YARA en el binario JPEG `assets/images/collage.jpg`) y `supabase` (`HIGH`, `13` matches por documentación oficial de `RLS`/privilegios en `SKILL.md` y `CHANGELOG.md`).

---

## 4. Evaluación estática de repositorios externos (2026-12-17)

Inspección estática read-only (sin ejecutar scripts ni instalar paquetes; detalle completo en [ADR-0003](decisions/0003-auditoria-herramientas-externas.md)):

| Repositorio | Licencia | Compatibilidad y seguridad | Solapamiento | Decisión |
| --- | --- | --- | --- | --- |
| `DietrichGebert/ponytail` | MIT | Hooks JS locales limpios; la regla cruda carecía de YAML frontmatter en Antigravity. | Complementa disciplina de edición en `AGENTS.md`. | **Incorporado adaptado** en [`.agents/rules/ponytail.md`](../.agents/rules/ponytail.md). Plugin Codex documentado como opcional. |
| `Panniantong/Agent-Reach` | MIT | CLI Python 3.10+; `install.md` sugiere `curl \| sh` para `uv`. Código limpio. | Sin solapamiento local. | **Solo documentado** para exploración/lectura web separada de la ejecución. |
| `tashfeenahmed/freellmapi` | MIT | Router OpenAI-compatible externo (`curl \| bash`, catálogo en `freellmapi.co`). Riesgo de fuga de datos. | N/A | **Prohibido en el ERP.** Solo pruebas personales aisladas de maquetación. |
| `AgriciDaniel/claude-seo` | MIT | 30 sub-skills SEO/CWV/GEO para Claude Code; hooks incompatibles con Codex. | ERP privado (`anon` bloqueado); SEO no aplica. | **No instalar.** Reutilizar criterios de semántica y CWV en triple verificación. |
| `alibaba/open-code-review` | Apache-2.0 | CLI `ocr` en Go + 2 skills; requiere endpoint LLM propio. | Parcial con `code-reviewer` y `erp-quality-review`. | **No instalar ahora.** Opción futura tras autorización. |
| `cloudflare/security-audit-skill` | MIT | Limpia pero masiva (50–150 agentes, `advise.cjs`), excesiva en tokens. | Solapa con `security-engineer` y `supabase`. | **No instalar.** Usar solo criterios de *diff review* y *trust boundaries*. |
| `addyosmani/agent-skills` | MIT | 26 skills web limpias. | Alto solapamiento con las 5 `erp-*` y `vune-erp-ui-patterns`. | **No instalar en bloque.** Mantener skills locales ajustadas a Vuné. |
| `mattpocock/skills` | MIT | Skills limpias (`grill-with-docs`, `domain-modeling`, `tdd`, `diagnosing-bugs`). | Solapamiento directo de `tdd` y `diagnosing-bugs` con `erp-*`. | **No instalar ahora.** Evaluar a futuro solo `grill-with-docs` / `domain-modeling`. |

---

## 5. Herramientas CLI locales instaladas y comandos de uso (2026-12-17)

Instaladas globalmente en el entorno local (`PATH` actualizado en `~/.zshrc` con `/opt/homebrew/bin`, `~/.local/bin` y `~/.npm-global/bin`):

| Herramienta | Versión / Ruta | Uso principal |
| --- | --- | --- |
| **`uv`** | `0.13.17` (`/opt/homebrew/bin/uv`) | Gestor aislado de herramientas Python (`3.13`). |
| **`skillspector`** | `2.14.0` (`~/.local/bin/skillspector`) | `skillspector scan /tmp/<repo> --no-llm --format json --output /tmp/skill-inspector-report.json` |
| **`reach`** (`skill-reach`) | `0.1.0` (`~/.local/bin/reach`) | `reach lint .agents/skills/` y `reach overlap .agents/skills/` |
| **`playwright`** | `1.66.0` (`~/.npm-global/bin/playwright`) + Chromium (`v1259`) | Pruebas responsive (`360px` a desktop) y QA en navegador headless. |
| **`ocr`** (`@alibaba-group/open-code-review`) | `1.14.14` (`~/.npm-global/bin/ocr`) | Revisión asistida complementaria *(requiere configurar `ocr config provider` / `ocr config model` antes del primer uso)*. |
| **`agent-reach`** | `1.6.2` (`~/.local/bin/agent-reach`) | Exploración y lectura web separada de la ejecución del ERP (`agent-reach read <url>`). |
| **Plugin `ponytail` en Codex** | `5.4.0` (`~/.codex/plugins/cache/ponytail/ponytail/5.4.0`) | Instalado vía `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex plugin add ponytail@ponytail` *(revisar/aprobar hooks en `/hooks` al abrir Codex)*. |
