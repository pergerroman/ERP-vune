# Flujo de Trabajo Multiagente — ERP Estudio Vuné

Guía operativa para coordinar el agente principal, los **14 roles especialistas** en `.agents/agents/`, Codex (`codex-bridge`) y Stitch sobre `/Users/pergerroman/Documents/GitHub/ERP-vune`, manteniendo como fuente única de verdad a [AGENTS.md](../AGENTS.md) y la disciplina de cambio mínimo en [ponytail.md](../.agents/rules/ponytail.md).

## Estado operativo: Hechos confirmados, Propuestas y Decisiones pendientes

- **Hechos confirmados:**
  - Existen 14 roles definidos en `.agents/agents/`, 2 reglas permanentes en `.agents/rules/` (`erp-vune-core.md` y `ponytail.md`) y 15 skills en `.agents/skills/` (5 base previas + 5 `erp-*` + `graphify` + 4 de `addyosmani/agent-skills`).
  - `codex-bridge` opera vía MCP con `scope: "erp-vune"` e hilo principal `erp-vune-orchestration`.
  - Stitch opera vía MCP en el proyecto `projects/8106487745655608461` (`assets/9643ed4d60f5448fb5c2c3b7f0692d48`).
  - Están instaladas localmente las CLIs `uv`, `skillspector`, `reach`, `ocr`, `playwright`, `agent-reach` y `graphify` (`graphifyy 0.9.131`), con el grafo AST local generado en `graphify-out/` (ignorado en `.gitignore`).
- **Propuestas (sujetas a autorización del usuario antes de instalar/activar):**
  - Instalar opcionalmente el plugin Ponytail en Codex o las CLIs `SkillSpector`, `skill-reach` y `ocr` (ver [skills-instaladas.md](skills-instaladas.md) y [ADR-0003](decisions/0003-auditoria-herramientas-externas.md)).
- **Decisiones pendientes (intocables sin orden explícita del usuario):**
  1. Cierre de migración a `sistema.estudiovune.com` (redirección `308` desde `erp-vune.vercel.app`, `Site URL` en Supabase Auth, secreto `ERP_APP_URL` y URLs en Edge Functions/plantillas).
  2. Alta del usuario técnico `admin` en Supabase Auth.
  3. Definición de `CRON_SHARED_SECRET` (Supabase Secrets + Vault `cron_shared_secret`) para envío EOD automático con `pg_cron`.

---

## 1. Roles del equipo (`.agents/agents/`)

| Rol (archivo) | `mainAgent` | `model` | Política ejecución | Función principal | Edita código |
| --- | --- | --- | --- | --- | --- |
| [`technical-lead`](../.agents/agents/technical-lead.md) | `true` | `pro` | `sandbox` | Coordina alcance, contratos, arbitraje y cierre | Solo ajustes menores directos |
| [`product-manager`](../.agents/agents/product-manager.md) | `false` | `pro` | `off` | Alcance v1, reglas `designer`/`admin`, criterios | No |
| [`software-architect`](../.agents/agents/software-architect.md) | `false` | `pro` | `sandbox` (read-only) | Fronteras UI / `src/services/` / Supabase | No |
| [`creative-director`](../.agents/agents/creative-director.md) | `false` | `pro` | `off` | Custodia identidad visual y voz Vuné | No |
| [`ux-ui-designer`](../.agents/agents/ux-ui-designer.md) | `false` | `pro` | `off` | Flujos y wireframes nuevos en Stitch | No |
| [`design-engineer`](../.agents/agents/design-engineer.md) | `false` | `pro` | `sandbox` | Stitch + `vune-tokens.css` → UI accesible | Sí (UI/CSS/componentes) |
| [`frontend-engineer`](../.agents/agents/frontend-engineer.md) | `false` | `inherit` | `sandbox` | Vistas `src/pages/`, estado, consumo servicios | Sí (`src/`) |
| [`backend-engineer`](../.agents/agents/backend-engineer.md) | `false` | `pro` | `sandbox` | `src/services/`, Edge Functions Deno, reglas | Sí (servicios/functions) |
| [`database-engineer`](../.agents/agents/database-engineer.md) | `false` | `pro` | `sandbox` | Migraciones SQL, RLS, RPCs, Storage, `pg_cron` | Sí (`supabase/migrations/`) |
| [`qa-engineer`](../.agents/agents/qa-engineer.md) | `false` | `flash` | `sandbox` | Flujos, borde, build y responsive (`360px`+) | No |
| [`security-engineer`](../.agents/agents/security-engineer.md) | `false` | `pro` | `sandbox` (read-only) | Auth, `email_confirmed_at`, RLS, `anon`, secretos | No |
| [`performance-engineer`](../.agents/agents/performance-engineer.md) | `false` | `pro` | `sandbox` | Queries SQL, RPCs, carga y bundle Vite | No |
| [`devops-engineer`](../.agents/agents/devops-engineer.md) | `false` | `inherit` | `sandbox` | Config Vercel/Supabase/env templates/CI | Sí (solo infra/config) |
| [`code-reviewer`](../.agents/agents/code-reviewer.md) | `false` | `pro` | `sandbox` (read-only) | Auditoría independiente pre-cierre (`ponytail`) | No |

> Los 8 roles de análisis, diseño o revisión (`product-manager`, `software-architect`, `creative-director`, `ux-ui-designer`, `qa-engineer`, `security-engineer`, `performance-engineer`, `code-reviewer`) no poseen `edit_file` ni `write_file`. En `software-architect`, `security-engineer` y `code-reviewer`, `run_command` está acotado estrictamente a inspección read-only (`git status`, `git diff`, `npm run build`, `ls`, `rg`).

---

## 2. Matriz de decisión por tipo de tarea y activación mínima

**Principio de activación mínima:** todo ajuste menor o puntual (copy, fix local de 1 archivo, consulta simple) lo resuelve el agente principal sin lanzar subagentes. Solo se activan los especialistas indispensables según la tabla:

| Tipo de tarea | Conjunto mínimo sugerido | Skills clave | Handoffs externos |
| --- | --- | --- | --- |
| Ajuste menor UI/lógica en 1 archivo | Agente principal directo | `.agents/rules/ponytail.md` | Ninguno |
| Pantalla nueva o rediseño complejo | `ux-ui-designer` → `design-engineer` + `frontend-engineer` → `code-reviewer` | `vune-identity`, `erp-design-system`, `vune-erp-ui-patterns` | Stitch (`projects/8106487745655608461`) solo para layout inicial; Codex opcional |
| Bug en UI, servicios o Supabase | `qa-engineer` (reproducción) → especialista dueño (`frontend`/`backend`/`database`) → `code-reviewer` | `erp-debugging`, `erp-test-driven-development`, `graphify` | Ninguno salvo acción en navegador |
| Feature nueva punta a punta | `technical-lead` + (`product-manager` / `software-architect` si cambia contrato) → `database`/`backend`/`frontend` → `qa-engineer` + `code-reviewer` | `planning-and-task-breakdown`, `api-and-interface-design`, `erp-feature-development`, `supabase`, `erp-quality-review`, `documentation-and-adrs` | Codex si se delega capa frontend |
| Optimización de bundle, queries o render | `performance-engineer` → dueño (`frontend`/`database`) → `qa-engineer` | `performance-optimization`, `graphify`, `supabase-postgres-best-practices` | Ninguno |
| Cambio de esquema, RLS, RPC o Edge Function | `database-engineer` / `backend-engineer` → `security-engineer` + `performance-engineer` | `supabase`, `supabase-postgres-best-practices` | MCP `supabase_mcp` (sin migraciones destructivas sin permiso) |
| Correos HTML o templates Auth | `creative-director` + `design-engineer` → `qa-engineer` | `vune-identity`, `erp-design-system` | Resend MCP / Codex solo si hay carga manual autorizada |
| Config Vercel / DNS / CI | `devops-engineer` → `security-engineer` | `erp-vune-orchestration` | Vercel MCP / Codex en cPanel solo con autorización expresa |

---

## 3. Contratos previos, propiedad disjunta y worktrees

1. **Acuerdo de contrato antes de paralelizar:** antes de lanzar workers en paralelo entre UI, `src/services/` y SQL, el `technical-lead` (o el agente principal) fija por escrito:
   - Nombres exactos de tablas, columnas, políticas RLS y firmas RPC.
   - Firmas de funciones exportadas en `src/services/*.js` y fachada `dataStore.js` (ver [architecture/overview.md](architecture/overview.md)).
   - Estados de UI requeridos (carga, vacío sin datos demo, error accionable) y selectores/tokens de `src/styles/vune-tokens.css`.
2. **Propiedad disjunta obligatoria:** queda prohibido que dos agentes o subagentes escriban sobre el mismo archivo en paralelo.
3. **Aislamiento con worktrees:** cuando una tarea requiere pruebas aisladas o paralelismo de alto riesgo sobre archivos cercanos, usar `workspace: "share"` o `"branch"` para workers independientes, integrando cambios al cierre y manteniendo la verificación compartida en `inherit`.

---

## 4. Protocolo de handoff: Codex (`codex-bridge`) y Stitch

### Codex (`codex-bridge`, `scope: "erp-vune"`)
- **Hilo principal:** `erp-vune-orchestration` (o hilos dedicados por tema, p. ej. `erp-vune-domain-setup`, `erp-vune-email-templates`).
- **Sandbox por defecto:** `ask_codex` se invoca siempre con `sandbox: "read-only"` salvo pedido explícito del usuario para que Codex modifique archivos.
- **Al delegar tareas de código:**
  - Registrar tarea con `create_task` y compartir especificación vía `set_context` (nunca inline si es extensa).
  - Delimitar qué archivos puede tocar Codex (`src/`, `design/emails/`) y qué tiene prohibido (`supabase/migrations/`, RLS, secretos).
  - Exigir respuesta con: archivos modificados, resultado real de `npm run build` y actualización `update_task` a `done`.
- **Acciones en navegador o dashboards sin API/MCP (cPanel, Supabase Auth Templates, Redirect URLs):**
  - Requieren **autorización explícita previa del usuario** antes de ejecutarse.
  - **Cero exposición de credenciales:** prohibido leer, copiar o enviar `docs/credenciales-correos.local.md`, `.env`, `.env.local`, claves `service_role`, tokens de cPanel o `CRON_SHARED_SECRET` por `send_message`, `set_context` o `ask_codex`.

### Stitch (`projects/8106487745655608461`)
- **Uso válido:** exclusivamente para explorar layout y composición de **pantallas nuevas o rediseños complejos** usando el Design System `assets/9643ed4d60f5448fb5c2c3b7f0692d48`. Sus exports se guardan como referencia en `design/stitch/`.
- **Prohibiciones:** nunca usar Stitch para lógica JavaScript, arquitectura de servicios ni para editar pantallas que ya están integradas en `src/pages/`.

---

## 5. Resolución de conflictos

1. **Roles de revisión sin edición:** `code-reviewer`, `qa-engineer`, `security-engineer`, `performance-engineer`, `software-architect`, `creative-director`, `ux-ui-designer` y `product-manager` reportan hallazgos por gravedad con archivo y línea exacta, sin editar código.
2. **Arbitraje técnico:** ante discrepancias entre especialistas (p. ej. UX vs. performance o esquema vs. frontend), [`technical-lead`](../.agents/agents/technical-lead.md) arbitra aplicando `AGENTS.md` (los requisitos explícitos del usuario y contratos existentes prevalecen sobre propuestas nuevas).
3. **Responsabilidad final:** el agente principal conserva la responsabilidad final frente al usuario sobre el diff integrado, las pruebas ejecutadas y los pendientes reportados.

---

## 6. Triple verificación obligatoria de cierre de hito

*(Estado actual del entorno: `/ponytail-review`, `ocr` y `claude-seo` **no** están instalados de forma nativa en Antigravity; se detalla primero el camino local obligatorio ejecutable hoy y luego las extensiones opcionales).*

| Pilar | Flujo local obligatorio en Antigravity (hoy) | Complemento opcional (Codex / CLI si se instala) |
| --- | --- | --- |
| **1. Higiene de código** | Revisión independiente con [`code-reviewer`](../.agents/agents/code-reviewer.md) + reglas de [ponytail.md](../.agents/rules/ponytail.md) + skill [erp-quality-review](../.agents/skills/erp-quality-review/SKILL.md). | `/ponytail-review` en Codex y `ocr` (`alibaba/open-code-review`). |
| **2. Validación visual y funcional** | `export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build` (exit `0`) + pruebas responsive (`360px` a desktop) con **Playwright** ante cambios de UI. | N/A |
| **3. Semántica, accesibilidad y seguridad** | [erp-design-system](../.agents/skills/erp-design-system/SKILL.md) + skills globales `a11y-debugging` y `modern-web-guidance` + verificación RLS, `email_confirmed_at IS NOT NULL`, `REVOKE ALL` a `anon` y Storage privado si se tocó Supabase. | Checklist de semántica/rendimiento tomado de `claude-seo` (ver [ADR-0003](decisions/0003-auditoria-herramientas-externas.md)). |

**Regla de honestidad:** nunca afirmar que una prueba, build o chequeo pasó sin haberlo ejecutado en la sesión actual. Si falta entorno vivo (p. ej. sesión Playwright autenticada o Supabase), informarlo explícitamente como pendiente.

---

## 7. Uso cotidiano, `/swarm`, `/run-workflow` y herramientas aisladas

- **Orquestación nativa (`/swarm` y `/run-workflow`):** disponibles en Antigravity para dividir hitos independientes o ejecutar flujos repetibles. **Regla obligatoria:** inspeccionar y aprobar el plan o script generado **antes** de ejecutar acciones sobre archivos o comandos.
- **Frases breves de arranque sugeridas:**
  - *Feature completa:* `"Necesito agregar [funcionalidad] siguiendo AGENTS.md y erp-feature-development; definí primero contrato de servicios/SQL y archivos por rol antes de editar."`
  - *Bugfix:* `"Reproducí y corregí [síntoma] con erp-debugging y ponytail.md; mostrame causa raíz, diff mínimo y salida de npm run build."`
  - *Revisión de cierre:* `"Ejecutá la triple verificación de docs/agent-workflow.md sobre los cambios actuales sin editar código."`
- **Graphify (`graphifyy 0.9.131` + `.agents/skills/graphify`):** usar `graphify query "<tema>"`, `graphify explain "<símbolo>"` o `graphify path "<A>" "<B>"` sobre `graphify-out/graph.json` **antes** de hacer búsquedas extensas o refactors transversales entre `src/pages/`, `src/services/` y `src/main.js`. Consume `0` tokens de LLM para la extracción AST local y evita lecturas redundantes de archivos.
- **Skills incorporadas de Addy Osmani (`addyosmani/agent-skills`, MIT):** se incorporaron únicamente las 4 que aportan valor sin solapar con `erp-*` ni `vune-*`:
  - `planning-and-task-breakdown`: para partir pedidos complejos en subtareas ordenadas antes de paralelizar.
  - `api-and-interface-design`: para cerrar contratos estables entre `src/services/`, RPCs y Edge Functions.
  - `performance-optimization`: para medir antes de optimizar (p. ej. code-splitting del bundle Vite y consultas).
  - `documentation-and-adrs`: para registrar decisiones en `docs/decisions/` y evitar desvíos documentales.
- **OmniRoute (`cheaper-inference/OmniRoute`, MIT):** **no es necesario incluirlo** en `ERP-vune`. El ERP no consume LLMs en runtime, y Antigravity/Codex/Stitch ya operan con sus proveedores nativos. Su único uso opcional (fuera del repositorio) sería en desarrollo local como endpoint OpenAI-compatible para CLIs externas como `ocr`, respetando la misma prohibición de no enviar código ni datos del estudio a tiers gratuitos externos.
- **Agent Reach (`Panniantong/Agent-Reach`):** restringido exclusivamente a **exploración y lectura** de documentación o web externa, separado de la ejecución de código en el ERP.
- **FreeLLMAPI (`tashfeenahmed/freellmapi`):** uso **estrictamente aislado** para pruebas personales de maquetación fuera del proyecto. **Prohibido** conectarlo al ERP o enviarle código fuente, esquemas o datos de Estudio Vuné/clientes.
- **Plugin Ponytail en Codex (instalación manual opcional por el usuario):**
  1. `codex plugin marketplace add DietrichGebert/ponytail`
  2. `codex plugin add ponytail@ponytail`
  3. Revisar y aprobar los hooks locales en `/hooks` dentro de Codex (la regla equivalente para Antigravity ya vive adaptada en [ponytail.md](../.agents/rules/ponytail.md)).
