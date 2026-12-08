# Contexto del proyecto ERP Vuné

## Propósito

Construir un ERP interno para Estudio Vuné que centralice clientes, proyectos, tareas, registro de horas, presupuestos, documentación y control financiero. La primera versión está pensada para el equipo interno de dos personas y prioriza una experiencia desktop.

Este documento consolida el chat **Diseño de ERP interno** y los documentos de referencia guardados en Drive:

- [01 - Definición, Arquitectura y Alcance v1](https://docs.google.com/document/d/1kGva6OrOse6wNnKbYm5at1WuNHPgBhImaSt5pJe5xus/edit)
- [02 - Flujos de Usuario y Estructura de Pantallas](https://docs.google.com/document/d/1844z3AvinHop6vmyihal9KYXuh6l-kJ6-RBuNnqZYl0/edit)

## Usuarios y permisos iniciales

- **Diseñador:** usuario operativo; puede gestionar clientes, proyectos, etapas, tareas, asignaciones y horas del estudio.
- **Administrador del sistema:** soporte, configuración y control global; puede corregir registros restringidos o reabrir cierres, dejando trazabilidad.
- En la etapa inicial ambos integrantes tienen tareas similares. Los KPIs personales configurables y el portal de clientes quedan para etapas posteriores.
- Los permisos y el filtrado de datos deben aplicarse en backend/base de datos, no sólo ocultando controles en la interfaz.

## Alcance funcional previsto

- Clientes y sus fichas.
- Proyectos vinculados a clientes, etapas y plantillas.
- Tareas, responsables, fechas, estados, dependencias y referencias.
- Cronómetro global y carga/edición manual de bloques de tiempo.
- Presupuestos numerados automáticamente, seguimiento interno, versiones/snapshots y PDF con contrato y términos y condiciones.
- Control interno de facturación, legajo documental y reportes.
- La v1 no emite comprobantes fiscales desde el ERP.

## Flujos ya conversados

### Inicio desde un sistema vacío

El recorrido de uso definido en el chat es: crear cliente → crear proyecto asociado → crear una tarea → iniciar el cronómetro. El cliente puede crearse desde su sección o durante el alta del proyecto; en este último caso, al volver debe conservarse lo completado en el formulario de proyecto.

### Trabajo diario sobre una tarea

Con sesión iniciada y una tarea existente, la persona abre el detalle, inicia el cronómetro, sigue trabajando aunque navegue a otras secciones y detiene el registro. El registro guarda usuario, tarea, inicio, fin y duración. Se contemplan alternar de tarea, revisión, correcciones, bloqueo y carga manual. Las reglas exactas de pausa, cambio de tarea, edición y alertas siguen pendientes de especificación.

### Presupuestos

El presupuesto se asocia a un cliente o prospecto, queda registrado internamente, recibe numeración automática al formalizarse y produce un PDF con el contrato y términos y condiciones al final. El sistema debe guardar el documento emitido y un snapshot histórico de conceptos, importes y términos. Se necesita seguimiento de estado, notas y próxima fecha de contacto. Si se acepta, debe poder convertirse en proyecto o vincularse a uno.

El formato propuesto en la conversación fue `PRE-AAAA-####`. Los estados mencionados incluyen Borrador, Emitido/Enviado, Aceptado, Rechazado y Vencido; hay que acordar el flujo canónico y qué acciones cambian cada estado. Las modificaciones posteriores a una emisión deben conservar las versiones previas bajo el mismo número.

## Navegación y dirección de interfaz

La propuesta de navegación incluye Inicio, Proyectos, Planificación, Tiempo, Clientes, Presupuestos, Facturación y Reportes. El cronómetro debe permanecer accesible globalmente. La ficha del proyecto funciona como centro del trabajo y contiene tareas y su avance.

Dirección inicial: desktop-first, interfaz clara y aireada, tomando Simmmply como referencia funcional/estética sin copiarla. El sistema visual debe seguir la identidad Vuné; la skill del proyecto está en [`vune-identity`](vune-identity/SKILL.md).

## Arquitectura propuesta en la documentación base

- Frontend desacoplado: HTML, Tailwind CSS (Starting Point UI) y JavaScript nativo; Alpine.js sólo si alguna vista con estado complejo lo justifica.
- Backend/API y datos: Supabase con PostgreSQL, Auth, Storage y Row Level Security.
- PDFs: generación en servidor desde plantillas HTML/CSS y almacenamiento de snapshots.
- Mantener separadas presentación, lógica de negocio, API y persistencia.

Estas son decisiones propuestas/documentadas, no una implementación existente. Confirmar stack y estructura antes de iniciar código funcional.

## Decisiones pendientes y puntos a reconciliar

1. **Inicio vacío:** algunos documentos sugieren crear proyecto como acción principal y dar de alta el cliente dentro del formulario; el chat describe entrar a Clientes y crear primero un cliente. Elegir una experiencia principal y conservar el alta contextual.
2. **Presupuestos:** cerrar estados, transición entre Emitido y Enviado, cuándo se asigna el número, vigencia, seguimiento, prospectos/cliente rápido, conversión y política de versiones.
3. **Cronómetro:** precisar pausa, cambio de tarea, una sesión activa por usuario, corrección de registros y tratamiento de sesiones abiertas ante cierres inesperados.
4. **Proyectos y tareas:** cerrar vocabulario de estados y permisos para cambios, bloqueos y archivado.
5. **Alcance v1:** priorizar entre módulo documental, facturación/reportes y KPIs, algunos amplios en el documento de alcance.
6. **Presupuesto contractual:** contenido legal y diseño final de términos y condiciones se definirán después.

## Forma de trabajo

1. Cerrar reglas de negocio y excepciones antes de implementar cada flujo.
2. Convertir cada flujo en estados de pantalla, campos, acciones, validaciones y resultados.
3. Mantener este contexto y la documentación de Drive alineados cuando se acuerden cambios.
4. Usar Stitch para explorar vistas desde wireframes/tokens y Codex para adaptar el resultado a la arquitectura del repositorio.
5. Usar Figma MCP para leer o trabajar sobre los archivos de diseño cuando se proporcione el archivo/nodo correspondiente. La integración Figma MCP ya está disponible en el entorno Codex.

## Fuente de verdad

Los documentos de Drive son la base inicial; este archivo es el resumen de trabajo local y debe actualizarse cuando se validen decisiones nuevas. Si hay contradicciones, registrar la decisión acordada y reflejarla en ambas fuentes en lugar de asumir que una propuesta anterior ya fue aprobada.
