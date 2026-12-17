---
name: erp-design-system
description: >-
  Asegura consistencia visual, tipográfica, de accesibilidad y responsive con el sistema de diseño
  de Estudio Vuné en ERP-vune. Usar al diseñar, adaptar vistas de Stitch, editar estilos o auditar
  componentes de interfaz en `src/`.
---

# Sistema de Diseño y Auditoría UI — ERP-vune

Proceso operativo para diseñar, implementar o auditar interfaces del ERP respetando la identidad de Estudio Vuné sin redefinir tokens ni duplicar reglas ya documentadas.

## Pasos

1. **Lectura obligatoria previa (sin duplicar su contenido):**
   - Leer `src/styles/vune-tokens.css` como única fuente de verdad de variables CSS, superficies, radios y clases utilitarias.
   - Leer `.agents/skills/vune-identity/SKILL.md` (criterio de marca y voz) y `.agents/skills/vune-erp-ui-patterns/SKILL.md` (patrones de conversión Stitch → `src/pages/`, `Shell.js`, `TaskModal.js` y JS vanilla).
   - No redefinir `:root`, no inventar paletas paralelas ni sumar librerías CSS/UI externas sin autorización.

2. **Validar jerarquía tipográfica y datos numéricos:**
   - Verificar que `Averia Gruesa Libre` (`.page-title`) se use exclusivamente en el `<h1>` principal de la vista.
   - Verificar `Inter` en navegación, labels, botones, formularios y texto corrido.
   - Confirmar `JetBrains Mono` con `.tabular-nums` en horas, cronómetros, fechas tabulares, códigos (`PRES-AAAA-####`, `USR-`, `CLI-`, `PRY-`, `TAR-`), tarifas y montos.

3. **Comprobar paleta semántica y contraste WCAG AA+:**
   - Mantener fondo app `#F6F3EC`, sidebar `#F7F7F4`, superficies/tarjetas `#FFFFFF`, texto principal `#1E1E1E` y bordes por contraste sutil (`--border-default`), evitando gradientes y sombras pesadas.
   - Respetar el cian `#32C8E1` reservado al cronómetro activo y al foco visible, y los colores semánticos (`--status-ok-*`, `--status-warn-*`, `--status-danger-*`, `--status-info-*`).
   - Confirmar contraste WCAG AA+ (mínimo `4.5:1` en texto normal y `3:1` en texto grande/controles), prestando atención a textos secundarios/muted y combinaciones sobre fondos de estado.

4. **Verificar foco, teclado y accesibilidad de controles:**
   - Comprobar navegación completa por `Tab` / `Shift+Tab`, orden lógico y anillo `:focus-visible` visible (`2px solid var(--vune-cyan)`).
   - Confirmar `<label>` asociado (visible o `sr-only`) en todos los inputs/selects, `aria-label` en botones de solo ícono, `aria-pressed` / `aria-current` en estados interactivos y uso de `<dialog>` nativo (como en `TaskModal.js`) con cierre por `Escape` y backdrop.
   - Respetar `prefers-reduced-motion: reduce`.

5. **Validar estados de interfaz y comportamiento responsive (`360px` a desktop):**
   - Comprobar que toda vista o bloque de datos contemple **estado de carga**, **estado vacío** (con acción o guía clara, sin datos demo) y **estado de error** accionable.
   - Probar o revisar la grilla y tablas desde `360px` (mobile: sidebar colapsado/drawer, sin desborde horizontal, controles táctiles cómodos) hasta tablet (`768px`–`1023px`) y desktop (`>= 1024px`).

6. **Documentar excepciones de diseño:**
   - Si una vista requiere apartarse puntualmente de un patrón (ej. una tabla financiera densa en mobile o un token puntual de `background_colors`), justificar la excepción por escrito indicando qué regla se flexibilizó, el motivo técnico y cómo se resguarda la legibilidad.

## Criterios de salida

- Lectura verificada de `src/styles/vune-tokens.css`, `vune-identity` y `vune-erp-ui-patterns` sin duplicación de `:root` ni tokens locales.
- Jerarquía tipográfica, contraste WCAG AA+, navegación por teclado y `:focus-visible` verificados.
- Estados vacío, carga y error implementados o verificados sin datos demo.
- Diseño sin desborde horizontal desde `360px` hasta desktop y cualquier excepción documentada explícitamente.
