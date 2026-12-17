# ADR-0003: Auditoría de herramientas y repositorios externos

- **Estado:** Decisión documentada (2026-12-17, sin instalación de binarios globales)
- **Contexto:** Se evaluaron de forma estática (solo lectura en directorio temporal aislado, sin ejecutar scripts ni instalar CLIs globales) `8` repositorios externos candidatos para reforzar la disciplina de código, auditoría de seguridad, revisión, SEO/semántica, exploración web y pruebas de maquetación alrededor de `ERP-vune`.
- **Alternativas consideradas:** instalar globalmente las `8` herramientas/skills en el repositorio y en el entorno local del usuario, frente a auditar licencia, compatibilidad y solapamientos antes de decidir qué incorporar o descartar.
- **Decisión:**
  1. **`DietrichGebert/ponytail` (MIT) — Incorporar adaptado:** regla limpia y complementaria; incompatible en crudo con Antigravity por carecer de frontmatter YAML. Se incorpora adaptada al español en [`.agents/rules/ponytail.md`](../../.agents/rules/ponytail.md) y se documenta el alta opcional del plugin en Codex (`/hooks`).
  2. **`Panniantong/Agent-Reach` (MIT) — Solo documentar (uso opcional separado):** CLI Python para lectura/exploración web externa; prohibido instalar scripts vía `curl | sh` sin permiso. Si se usa en el futuro, queda aislado a lectura/investigación fuera de la ejecución del ERP.
  3. **`tashfeenahmed/freellmapi` (MIT) — Prohibido en el ERP:** router a tiers gratuitos externos; riesgo de fuga de datos. Uso permitido únicamente en proyectos personales aislados de maquetación, nunca conectado a `ERP-vune` ni con datos propios/de clientes.
  4. **`AgriciDaniel/claude-seo` (MIT) — No instalar:** `30` sub-skills enfocadas en SEO/GEO público (el ERP es privado con `anon` bloqueado). Solo se aprovechan sus criterios de semántica HTML, metadatos y CWV en la triple verificación.
  5. **`alibaba/open-code-review` (`ocr`, Apache-2.0) — No instalar ahora:** CLI en Go + 2 skills con solapamiento parcial frente a `code-reviewer` y `erp-quality-review`; queda documentado como apoyo opcional futuro previa autorización.
  6. **`cloudflare/security-audit-skill` (MIT) — No instalar:** diseño masivo (50–150 agentes) desproporcionado en tokens para un estudio de 2 personas; se toman solo criterios de *diff review* y *trust boundaries* en `security-engineer`.
  7. **`addyosmani/agent-skills` (MIT) — No instalar en bloque:** `26` skills con alto solapamiento frente a `erp-*` y `vune-erp-ui-patterns`.
  8. **`mattpocock/skills` (MIT) — No instalar ahora:** `tdd` y `diagnosing-bugs` solapan con `erp-test-driven-development` y `erp-debugging`. Si se requiere a futuro, evaluar solo `grill-with-docs` y `domain-modeling`.
- **Consecuencias:**
  - **Positivas:** cero dependencias externas o CLIs sin autorizar, bajo consumo de contexto y trazabilidad clara de licencias y riesgos.
  - **Pendientes:** los comandos exactos de instalación para `SkillSpector`, `skill-reach` y `ocr` quedan listos en [skills-instaladas.md](../skills-instaladas.md) por si el usuario decide habilitarlos luego.
