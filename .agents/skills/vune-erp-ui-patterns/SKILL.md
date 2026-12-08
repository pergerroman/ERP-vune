---
name: vune-erp-ui-patterns
description: >-
  Patrones de desarrollo de interfaz para ERP Estudio Vuné (Vite + Tailwind CSS v4 +
  JavaScript vanilla ES Modules + Starting Point UI). Úsala al convertir HTML de Stitch
  en módulos de `src/pages/`, crear modales, tablas financieras, filtros, cronómetros
  y asegurar accesibilidad y consistencia con los tokens Vuné.
---

# Patrones de UI — ERP Estudio Vuné (Vanilla JS + Tailwind v4)

## Reglas de Conversión Stitch -> Código Producción (`src/pages/`)

1. **Descartar el Shell duplicado:** Los HTML exportados por Stitch en `design/stitch/` incluyen cabecera y sidebar de muestra. Al pasar a `src/pages/<Vista>.js`, extraer únicamente el contenido interno de `<main>` y montarlo dentro de `renderShell()` (`src/components/Shell.js`).
2. **Única fuente de verdad de tokens:** Toda variable CSS y utilidad base vive en `src/styles/vune-tokens.css`. No redefinir `:root` ni duplicar tokens en archivos de página.
3. **Jerarquía tipográfica estricta:**
   - `Averia Gruesa Libre` (`.page-title`) exclusivamente en el `<h1>` principal de cada pantalla.
   - `Inter` para toda navegación, etiquetas, tablas, formularios y botones.
   - `JetBrains Mono` con `font-variant-numeric: tabular-nums` (`.tabular-nums`) obligatorio en horas, cronómetros, fechas tabulares, códigos `PRES-AAAA-####`, tarifas y montos ARS/USD.
4. **Superficies y profundidad:**
   - Fondo app `#F6F3EC`, sidebar `#F7F7F4`, tarjetas/topbar `#FFFFFF`.
   - Separación por borde `1px solid rgba(91, 51, 33, 0.12)` — sin gradientes ni sombras paralelas pesadas.
   - Radios: tarjetas `16px` (`--radius-card`), inputs/selects `10px` (`--radius-control`), botones primarios y badges `999px` (`rounded-full`).
5. **Semántica de color:**
   - `#32C8E1` reservado para cronómetro en vivo y anillo `:focus-visible`.
   - `#979E6C` (`.status-ok`) al día / aprobado / avance.
   - `#BC5727` (`.status-warn`) dependencia de cliente / pendiente.
   - `#A1315B` (`.status-danger`) vencido / urgente / rechazado.

## Seguridad y Robustez en JS Vanilla

- **Escapar todo texto dinámico** con `escapeHtml()` (`src/utils/html.js`) antes de interpolarlo en template strings HTML para prevenir XSS.
- **Accesibilidad:** todos los inputs tienen `<label>` asociado (o `sr-only`), los modales usan `<dialog>` nativo con cierre por `Escape` y backdrop, los botones de ícono llevan `aria-label`, y los estados interactivos exponen `aria-pressed` / `aria-current`.
- **Degradación limpia (Supabase + Demo):** toda pantalla lee y muta vía `src/services/dataStore.js` (nunca consulta `supabase` directo desde el markup), garantizando que funcione tanto con sesión autenticada real como en modo demo local.
- **Verificación obligatoria:** ejecutar siempre `npm run build` al cerrar cada vista y confirmar 0 errores de Vite/Rollup.
