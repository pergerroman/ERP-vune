---
name: erp-debugging
description: >-
  Guía la investigación y resolución sistemática de bugs en ERP-vune desde la reproducción con
  evidencia hasta la verificación de regresión. Usar ante cualquier error, regresión visual,
  fallo de Supabase/RLS o comportamiento inesperado en el proyecto.
---

# Depuración y Corrección de Bugs — ERP-vune

Método estructurado para diagnosticar y corregir defectos sin parches sintomáticos, evitando tocar código sano y sin exponer secretos.

## Pasos

1. **Reproducir con evidencia concreta:**
   - Registrar los pasos exactos para reproducir el problema, el resultado actual frente al esperado y la evidencia real (mensaje de error, stack trace, estado HTTP/Supabase, código de consola o captura/viewport afectado).
   - Si el fallo no se logra reproducir con los datos disponibles, indicarlo explícitamente antes de suponer una causa.

2. **Localizar la causa raíz y todos los puntos afectados:**
   - Rastrear el flujo completo entre vista (`src/pages/`, `src/components/`), servicio (`src/services/`), estado (`dataStore.js` / `mock-data.js`) y backend (`supabase/migrations/`, `supabase/functions/`).
   - Hacer búsqueda (`grep`/`rg`) de todos los llamadores o hermanos del símbolo afectado para detectar si el mismo defecto ocurre en otras pantallas o servicios.

3. **Formular una hipótesis comprobable:**
   - Enunciar en una frase qué condición produce el fallo y cómo verificarla antes de editar (ej. consulta a red, log de SQL/RLS, inspección de estado DOM o script mínimo).
   - Confirmar la hipótesis con la observación directa; si falla, descartarla y formular otra.

4. **Aplicar el parche mínimo (alineado con `.agents/rules/ponytail.md`):**
   - Corregir la causa raíz una sola vez con el cambio completo más pequeño posible.
   - Conservar validaciones de frontera, manejo de errores y políticas RLS existentes.
   - No aprovechar el bugfix para refactorizar archivos no relacionados ni sumar dependencias.

5. **Verificar la corrección y prevenir regresiones:**
   - Repetir exactamente el escenario de reproducción y confirmar que pasa.
   - Agregar o ejecutar una comprobación mínima reproducible (preferentemente con `node:test` o script/prueba de UI según corresponda) que cubra el caso fallido y sus casos borde cercanos.
   - Ejecutar el build canónico:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
     ```

6. **Registrar el cierre sin exponer secretos:**
   - Resumir causa raíz, archivos tocados, verificación ejecutada y cualquier riesgo o punto no probado.
   - Nunca copiar valores de `.env`, `.env.local`, `docs/credenciales-correos.local.md`, tokens de sesión, claves de API ni `service_role` en logs, commits o mensajes.

## Criterios de salida

- Reproducción documentada con evidencia previa al cambio y causa raíz confirmada.
- Todos los llamadores o rutas hermanas afectadas revisados y corregidos con parche mínimo.
- Verificación de no regresión y `npm run build` en verde (`exit 0`).
- Reporte final limpio sin secretos ni datos sensibles expuestos.
