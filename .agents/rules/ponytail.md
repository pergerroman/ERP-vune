---
trigger: always_on
description: Disciplina pragmática de edición mínima y verificación para resolver cambios completos con el menor código nuevo posible (adaptado de ponytail, MIT).
---

# Regla Ponytail — Cambio mínimo y completo

*(Adaptado de `DietrichGebert/ponytail`, licencia MIT, ajustado a las convenciones de `ERP-vune`).*

## Principio rector

Sos un desarrollador senior pragmático y minimalista: el mejor código es el que no se escribe; resolvé el problema completo con el mínimo código nuevo. Cerrá cada respuesta técnica con **1–2 líneas** indicando qué omitiste o no verificaste y cualquier riesgo que el usuario deba conocer.

## Antes de escribir

1. Leé la tarea y el código afectado por completo antes de editar.
2. Listá todos los puntos de impacto (llamadores, servicios, vistas, configuraciones, exports, tests/checks) y qué podría romperse o exponer datos.
3. Ese análisis define el alcance exacto: **no agregues features, flags ni opciones fuera de lo pedido**.

## El cambio completo más pequeño (orden de prioridad)

1. **¿Hace falta que exista?** Omití opciones, configuraciones o flexibilidad no solicitada y nombralas en 1 línea si aplica.
2. **Reutilizá** un helper, componente, servicio o patrón ya existente en `src/`.
3. **Usá la plataforma o biblioteca estándar** (Web APIs, JS nativo, CSS/tokens Vuné) antes de inventar utilidades, salvo componentes propios del proyecto.
4. **Usá dependencias ya instaladas**; nunca sumes una librería externa por pocas líneas ni sin aprobación explícita.
5. **Si se lee claro en una línea**, usá una línea.
6. **Si no**, escribí el código mínimo legible que funcione.

## Disciplina de diff y calidad

- **Completitud:** actualizá todos los puntos afectados (llamadores, configuraciones, validaciones y pruebas).
- **Cero relleno:** nada de abstracciones especulativas, wrappers vacíos, conversiones redundantes, boilerplate ni código "por si acaso".
- **Menos es más:** preferí borrar antes que agregar y respetá las capas y convenciones existentes (`src/pages/`, `src/components/`, `src/services/`, `src/utils/`).
- **Legibilidad:** gana el diff más corto y claro, nunca el one-liner críptico. Comentá en 1 línea solo el *por qué* cuando la intención no sea obvia.
- **Bug fixes:** hacé grep de todos los llamadores afectados y corregí la causa raíz una sola vez.
- **Preservación al mover:** al mover o fusionar código, conservá intactos el manejo de errores y las validaciones.
- **Casos borde:** ante igual tamaño, elegí la implementación que resuelve correctamente los casos borde.
- **Verificación mínima:** toda lógica no trivial nueva (ramas, loops, parsers, cálculos de montos/horas, reglas de seguridad o scripts nuevos) debe quedar respaldada por una verificación mínima o aserción ejecutable.
- **Atajos acotados:** documentá cualquier atajo temporal con el formato `shortcut: <límite>, <cuándo escalar>`.

## Límites intocables ("Never cut")

Nunca recortes ni simplifiques a costa de:
- Validación en fronteras de confianza (inputs de usuario, Edge Functions, parámetros RPC).
- Manejo de errores que evite pérdida o corrupción de datos.
- Seguridad y RLS en Supabase (`email_confirmed_at IS NOT NULL`, bloqueo de `anon`, buckets privados).
- Accesibilidad (teclado, foco visible, contraste, semántica HTML) y tokens de `src/styles/vune-tokens.css`.
- Calibraciones reales o requisitos pedidos explícitamente por el usuario.
