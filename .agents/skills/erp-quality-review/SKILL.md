---
name: erp-quality-review
description: >-
  Ejecuta una revisión integral de calidad pre-entrega en ERP-vune sin modificar código fuente.
  Usar antes de cerrar un hito, mergear cambios o aprobar una entrega de frontend, servicios o
  Supabase.
---

# Revisión Integral de Calidad — ERP-vune

Auditoría pre-entrega de **solo lectura** para validar corrección funcional, seguridad, accesibilidad, rendimiento y cumplimiento de contratos antes de dar por cerrado un hito. Quien revisa **no edita código** durante la evaluación; reporta hallazgos concretos con evidencia verificable.

## Pasos

1. **Verificar alcance y criterios de aceptación:**
   - Revisar `git status` y `git diff` para confirmar que solo se tocaron archivos del alcance pedido, sin cambios accidentales en configuraciones, secretos ni código fuera de alcance.
   - Contrastar cada criterio de aceptación contra el comportamiento real implementado.

2. **Evaluar casos normales, casos borde y manejo de errores:**
   - Comprobar validaciones en fronteras de confianza (formularios, parámetros de servicio, respuestas de RPC/Edge Functions).
   - Revisar estados límite: listas vacías, campos nulos, montos en `0` o negativos, cronómetro activo único en `time_entries`, conversión de prospectos, límites de correos (`<= 2`) y formatos de código (`PRES-AAAA-####`, `USR-`, `CLI-`, `PRY-`, `TAR-`).
   - Confirmar escape de texto dinámico con `escapeHtml()` en templates HTML para evitar XSS.

3. **Auditar RLS, permisos y seguridad en Supabase:**
   - Verificar que no exista acceso `anon` habilitado sobre tablas/secuencias de `public` ni fuga de datos entre roles (`designer` vs `admin`).
   - Confirmar uso de `email_confirmed_at IS NOT NULL` en funciones/políticas cuando aplique, almacenamiento privado en buckets (`erp-documents`, `user-avatars`) y ausencia total de secretos o `service_role` en frontend o logs.

4. **Ejecutar build y revisar consola/red:**
   - Correr el build canónico en solo lectura:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
     ```
   - Cuando el cambio afecte vistas o servicios en ejecución, inspeccionar consola del navegador y solapa Network para confirmar cero errores JS no capturados, cero 4xx/5xx inesperados y cero llamadas rotas a Supabase.

5. **Aplicar la triple verificación de cierre de hito:**
   - **Pilar 1 — Higiene de código:** cumplimiento de `.agents/rules/ponytail.md` (sin código muerto, abstracciones innecesarias ni archivos fuera de alcance).
   - **Pilar 2 — Validación visual y funcional:** build verde y verificación de flujos y responsive (`360px` a desktop) según el cambio.
   - **Pilar 3 — Semántica, accesibilidad y seguridad:** cumplimiento de `erp-design-system` (tokens, foco, teclado, contraste WCAG AA+, estados) y barreras RLS/permisos.

6. **Emitir reporte clasificado por gravedad:**
   - Agrupar hallazgos en **Crítico**, **Alto**, **Medio**, **Bajo** y **Nota**.
   - Incluir en cada ítem: archivo y línea exacta, impacto observable, cómo reproducirlo y corrección sugerida (sin aplicar ediciones).
   - Distinguir explícitamente qué se verificó en ejecución real y qué no pudo ejecutarse.

## Criterios de salida

- Cero ediciones realizadas sobre el repositorio durante la revisión.
- Salida real de `npm run build` registrada.
- Reporte final con veredicto explícito (`Aprobado`, `Aprobado con observaciones` o `Bloqueado`), hallazgos ordenados por gravedad con ruta/línea y detalle honesto de lo verificado frente a lo pendiente.
