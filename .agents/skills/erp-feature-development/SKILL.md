---
name: erp-feature-development
description: >-
  Orquesta el desarrollo punta a punta de una funcionalidad en ERP-vune desde requisitos hasta
  revisión independiente. Usar al iniciar o implementar cualquier feature nueva o cambio de
  alcance en frontend, servicios o Supabase dentro de ERP-vune.
---

# Desarrollo de Funcionalidades — ERP-vune

Flujo incremental para construir funcionalidades nuevas o ampliaciones de negocio manteniendo intactas las reglas del ERP: acceso 100 % autenticado con Supabase (`dataStore.mode() === 'supabase'`, cero datos demo), RLS estricto, códigos inmutables (`USR-`, `CLI-`, `PRY-`, `TAR-`, `PRES-AAAA-####`) y tokens visuales en `src/styles/vune-tokens.css`.

## Pasos

1. **Relevar requisitos y reglas afectadas:**
   - Leer la solicitud, la vista/servicio afectado y `AGENTS.md` + `docs/product/overview.md` (o `docs/contexto.md`).
   - Verificar invariantes de negocio: tarifas únicamente en `projects` (`hourly` | `fixed`), `prospects` separado de `clients`, cronómetro en servidor (`time_entries`), máximo 2 correos por usuario (`public.user_emails`), acceso autenticado con `email_confirmed_at IS NOT NULL` y `anon` sin permisos.
   - Identificar los criterios de aceptación concretos y los casos borde antes de tocar código.

2. **Definir contratos de datos y UI antes de implementar:**
   - Si hay cambios de esquema, RPC o Edge Functions, fijar nombres de tablas, columnas, tipos, políticas RLS y payloads de entrada/salida.
   - Si hay cambios en `src/services/`, mantener la fachada de `src/services/dataStore.js` y la capa de servicios desacoplada de las vistas.
   - Si hay cambios de interfaz, acordar qué componente o vista se modifica (ej. `src/components/Shell.js`, `src/components/TaskModal.js`, `src/pages/*.js`), qué estados cubre (vacío, carga, error) y qué tokens de `src/styles/vune-tokens.css` usa.

3. **Activar la mínima cantidad de especialistas sin solapar escrituras:**
   - Asignar propiedad disjunta de archivos por capa (BD/Supabase, servicios, UI/CSS, revisión).
   - Nunca habilitar dos agentes o procesos editando el mismo archivo en paralelo; si dos cambios coinciden en la misma zona, secuenciar o aislar en worktree.
   - Si la tarea involucra UI nueva o ajustes visuales complejos, apoyarse en `erp-design-system`, `vune-erp-ui-patterns` y `vune-identity`.

4. **Implementar de forma incremental y minimalista:**
   - Seguir `.agents/rules/ponytail.md`: reutilizar helpers existentes (`escapeHtml()` en `src/utils/html.js`, `errors.js`, `timer.js`), no sumar librerías externas sin autorización y limitar el diff a lo pedido.
   - Si se agrega lógica no trivial (cálculos, parsers, reglas de negocio o validación SQL), acompañarla de verificación verificable (`erp-test-driven-development`).
   - Nunca hardcodear datos demo ni exponer credenciales o `service_role` en cliente o logs.

5. **Compilar y verificar en local:**
   - Ejecutar el build canónico del repo:
     ```bash
     export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH" && npm run build
     ```
   - Verificar la funcionalidad end-to-end (estado inicial, caso feliz, errores, permisos RLS, responsive `360px` a desktop y consola/red sin errores).

6. **Ejecutar revisión independiente y registrar pendientes:**
   - Pasar el resultado por revisión independiente (rol `code-reviewer` / `qa-engineer` o flujo de `erp-quality-review`) sin que el mismo autor se autoapruebe sin evidencia.
   - Documentar decisiones arquitectónicas relevantes, archivos modificados y cualquier pendiente o limitación explícita (sin tocar los pendientes globales bloqueados si no fueron solicitados).

## Criterios de salida

- Requisitos y contratos de datos/UI cumplidos sin violar invariantes de negocio ni RLS.
- Cero datos demo, cero secretos expuestos y cero colisiones de edición entre archivos.
- `npm run build` ejecutado con código de salida `0` y evidencia real de las pruebas realizadas.
- Revisión independiente completada (o hallazgos bloqueantes resueltos) y decisiones/pendientes registrados con claridad.
