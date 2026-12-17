# Sistema de Diseño — ERP Estudio Vuné

Referencia operativa unificada del lenguaje visual, tokens CSS, patrones de interfaz y plantillas de referencia de Estudio Vuné dentro de `ERP-vune`.

## Estado de fuentes y referencias

- **Hechos confirmados (fuentes de verdad operativas):**
  - **Tokens CSS ejecutables:** [src/styles/vune-tokens.css](../../src/styles/vune-tokens.css) (única fuente de verdad en código; prohibido redefinir `:root` o instalar librerías UI externas).
  - **Identidad de marca y voz:** [`.agents/skills/vune-identity/SKILL.md`](../../.agents/skills/vune-identity/SKILL.md). *(Nota: `docs/vune-identity/` conserva una copia local de referencia histórica; para trabajo de agentes usar `.agents/skills/vune-identity/`).*
  - **Patrones UI en Vanilla JS + Tailwind v4:** [`.agents/skills/vune-erp-ui-patterns/SKILL.md`](../../.agents/skills/vune-erp-ui-patterns/SKILL.md).
  - **Auditoría y checklist visual/a11y:** [`.agents/skills/erp-design-system/SKILL.md`](../../.agents/skills/erp-design-system/SKILL.md).
- **Material de referencia asociado:**
  - **Exports Stitch (`design/stitch/`):** 6 vistas base (`inicio.html`, `proyectos.html`, `clientes.html`, `calendario.html`, `presupuestos.html`, `facturacion-reportes.html`) generadas con el Design System `assets/9643ed4d60f5448fb5c2c3b7f0692d48` en `projects/8106487745655608461`.
  - **Correos HTML (`design/emails/`):** 7 plantillas transaccionales + `preview.html` documentadas en [design/emails/README.md](../../design/emails/README.md).
  - **Copia local de identidad:** [docs/vune-identity/SKILL.md](../vune-identity/SKILL.md) (se mantiene intacta como respaldo documental).
- **Decisiones pendientes:** cierre de URLs definitivas hacia `sistema.estudiovune.com` en plantillas de correo y Auth (pendiente técnico global #1).

---

## 1. Tokens y reglas visuales innegociables

| Elemento | Token / Valor en `vune-tokens.css` | Regla de uso |
| --- | --- | --- |
| Fondo de aplicación | `--vune-cream`: `#F6F3EC` | Base de `body` y espacio de trabajo |
| Superficies / tarjetas | `--bg-surface`: `#FFFFFF` | Paneles (`.panel`), topbar y diálogos |
| Sidebar | `--vune-warm-white`: `#F7F7F4` | Navegación lateral colapsable en mobile/tablet |
| Tinta / acción primaria | `--vune-ink`: `#1E1E1E` | Texto principal y botones primarios |
| Acento activo / foco | `--vune-cyan`: `#32C8E1` | Reservado exclusivamente al cronómetro en vivo y anillo `:focus-visible` |
| Bordes | `--border-default`: `rgba(91, 51, 33, 0.12)` | Separación sutil sin gradientes ni sombras pesadas |
| Semántica de estado | Base: `--vune-green` (`#979E6C`), `--vune-orange` (`#BC5727`), `--vune-burgundy` (`#A1315B`); texto: `--status-ok-fg` (`#4a502d`), `--status-warn-fg`, `--status-danger-fg` | Fondos translúcidos (`--status-*-bg`) + contraste de texto (`--status-*-fg`) en `.status-ok`, `.status-warn`, `.status-danger` |
| Radios | `--radius-card` (`16px`), `--radius-control` (`10px`), `--radius-pill` (`999px`) | Tarjetas, inputs/selects y badges/botones pill |

---

## 2. Tipografía e iconografía

- **`Averia Gruesa Libre` (`--font-display`, `.page-title`):** uso exclusivo en el `<h1>` principal de cada pantalla.
- **`Inter` (`--font-sans`):** navegación, formularios, etiquetas, tablas, modales y texto corrido.
- **`JetBrains Mono` (`--font-mono`, `.tabular-nums`):** obligatorio en horas, cronómetros, fechas tabulares, tarifas, montos y códigos (`USR-`, `CLI-`, `PRY-`, `TAR-`, `PRES-AAAA-####`).
- **`Material Symbols Outlined`:** iconografía estándar de controles y navegación.

---

## 3. Reglas de implementación y accesibilidad

1. **Conversión Stitch → `src/pages/`:** descartar header/sidebar duplicados de [design/stitch/inicio.html](../../design/stitch/inicio.html) (y hermanas) y montar solo `<main>` dentro de `renderShell()` (`src/components/Shell.js`).
2. **Modales nativos:** usar `<dialog>` nativo (patrón de `src/components/TaskModal.js`) con cierre por `Escape` y backdrop; *(nota: skills históricas mencionan `NewTaskModal.js`, pero el componente real en `src/components/` es `TaskModal.js`)*.
3. **Seguridad XSS:** escapar todo texto dinámico con `escapeHtml()` (`src/utils/html.js`) antes de interpolarlo en HTML.
4. **Accesibilidad y responsive:** contraste WCAG AA+, `:focus-visible` visible (`2px solid var(--vune-cyan)`), `<label>` asociado en todo control, `aria-label` en botones de ícono, soporte a `prefers-reduced-motion: reduce`, estados vacío/carga/error sin datos demo y cero desborde horizontal desde `360px` hasta desktop.
