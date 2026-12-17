---
name: erp-test-driven-development
description: >-
  Aplica desarrollo guiado por pruebas en ERP-vune usando herramientas nativas del entorno sin
  sumar dependencias no autorizadas. Usar al implementar lógica de negocio, parsers, cálculos
  financieros, servicios, reglas SQL o flujos de interfaz que requieran verificación reproducible.
---

# Desarrollo Guiado por Pruebas (TDD) — ERP-vune

Ciclo Rojo → Verde → Refactor adaptado al stack actual de ERP-vune (Vite + JS vanilla ES Modules + Supabase, sin runner instalado en `package.json`), usando `node:test` nativo de Node.js o scripts reproducibles en JS / Playwright local sin modificar `package.json` ni instalar paquetes no aprobados.

## Pasos

1. **Especificar el comportamiento observable:**
   - Definir qué debe observarse desde afuera (retorno de un servicio en `src/services/`, cálculo de horas/montos/rentabilidad, formateo `PRES-AAAA-####`, comportamiento de `TaskModal.js` o respuesta/restricción RLS en SQL).
   - Listar al menos un caso nominal, un caso borde y un caso de rechazo/error.

2. **Escribir un caso verificable que falle por la causa esperada (Rojo):**
   - **Para lógica pura / utilidades / servicios JS:** crear una prueba con `node:test` y `node:assert/strict` (disponibles nativamente en Node.js del entorno) y ejecutarla con `node --test <archivo>`.
   - **Para flujos UI / responsive:** usar un script reproducible con el Playwright local disponible o verificación DOM controlada, comprobando la falla concreta antes de implementar.
   - **Para reglas SQL / RLS:** usar una consulta o bloque transaccional con `ROLLBACK` verificable contra la base cuando corresponda, confirmando que el caso inválido falla o es rechazado como se espera.
   - Confirmar que la prueba falla **exactamente por el comportamiento faltante** y no por un error de sintaxis o ruta.

3. **Implementar lo mínimo necesario para pasar a verde (Verde):**
   - Escribir únicamente el código productivo necesario para satisfacer el caso planteado, respetando las capas del ERP y `.agents/rules/ponytail.md`.
   - Re-ejecutar la prueba y confirmar que pasa con salida limpia.

4. **Refactorizar manteniendo todo en verde:**
   - Simplificar nombres, eliminar duplicaciones evidentes en el diff recién escrito y verificar escape XSS (`escapeHtml()`), validaciones y casos borde.
   - Volver a correr las pruebas y el build canónico:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
     ```
   - Si se usaron scripts temporales de verificación fuera de una suite acordada del repo, limpiar los temporales o dejarlos únicamente donde indique el contrato de la tarea (sin ensuciar `src/` ni `package.json`).

## Criterios de salida

- Comportamiento observable definido antes de escribir código productivo.
- Evidencia de ejecución inicial fallando por la causa esperada (Rojo) y ejecución posterior en verde (Verde).
- Cero dependencias nuevas agregadas sin autorización previa.
- Refactor completado con pruebas y `npm run build` (`exit 0`) pasando al cierre.
