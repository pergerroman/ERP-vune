# ADR-0001: Sistema multiagente, reglas persistentes y 5 skills propias (`erp-*`)

- **Estado:** Aceptada e implementada (2026-12-17)
- **Contexto:** `ERP-vune` contaba con `5` skills base y coordinación informal entre Antigravity, Codex (`codex-bridge`) y Stitch, sin `AGENTS.md` unificado en raíz, sin roles especialistas acotados en `.agents/agents/` ni flujos reutilizables para feature development, debugging, TDD, design system y quality review. Además, la verificación de descubrimiento de Antigravity confirmó requisitos estrictos: frontmatter YAML obligatorio en `.agents/rules/*.md` (`trigger` + `description`), tope de `24 KB` / presupuesto agregado de `20.000` tokens y nombres exactos de herramientas en `.agents/agents/*.md`.
- **Alternativas consideradas:**
  1. Mantener un único prompt monolítico sin roles ni skills específicas (descartada por alto consumo de contexto y riesgo de colisiones o falta de revisión independiente).
  2. Instalar paquetes externos masivos (`addyosmani/agent-skills`, `cloudflare/security-audit-skill`) tal como vienen (descartada por solapamiento, exceso de agentes/tokens y referencias a stacks ajenos a JS vanilla + Supabase).
- **Decisión:**
  - Consolidar [AGENTS.md](../../AGENTS.md) en raíz como fuente única de verdad y activar `.agents/rules/erp-vune-core.md` (sin directiva inline `@[...]` sobre `AGENTS.md` para no duplicar presupuesto) más [`.agents/rules/ponytail.md`](../../.agents/rules/ponytail.md) (adaptación MIT de cambio mínimo).
  - Definir `14` roles en `.agents/agents/*.md` usando solo herramientas exactas del runtime, manteniendo `8` roles de análisis/revisión sin `edit_file`/`write_file` y arbitrados por `technical-lead`.
  - Incorporar `5` skills locales autónomas (`erp-feature-development`, `erp-quality-review`, `erp-design-system`, `erp-debugging`, `erp-test-driven-development`) sin sobrescribir las `5` skills previas, formalizando el protocolo en [agent-workflow.md](../agent-workflow.md).
- **Consecuencias:**
  - **Positivas:** separación clara entre ejecución y revisión independiente, cero escrituras simultáneas sobre el mismo archivo y flujos autónomos adaptados a Vite + JS vanilla + Supabase.
  - **Pendientes / Trade-offs:** `/ponytail-review`, `ocr` y `claude-seo` no están instalados hoy en Antigravity; la triple verificación opera con `code-reviewer` + `ponytail.md` + `erp-quality-review`, `npm run build` + Playwright, y `erp-design-system` + `a11y-debugging` + chequeo RLS.
