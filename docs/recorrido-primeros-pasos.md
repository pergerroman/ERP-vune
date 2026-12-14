# ERP Estudio Vuné — Recorrido de Primeros Pasos

> **Estado:** Borrador documental (pendiente de aprobación antes de implementar).  
> **Alcance:** Guía breve de inducción para el primer ingreso de usuarios internos (`designer` / `admin`).

---

## 1. Objetivo del recorrido

Mostrar al usuario, en su primer ingreso al sistema, la estructura general del ERP y las funciones principales de cada pantalla en menos de 2 minutos:

1. Explicar la relación básica entre módulos (`Clientes / Prospectos → Presupuestos → Proyectos → Tareas y Tiempo → Facturación / Reportes`).
2. Hacer un **recorrido rápido por los botones principales** de cada pestaña, sin entrar en configuraciones avanzadas ni detalles operativos secundarios.
3. Indicar las reglas básicas de uso (permisos, tarifas, cronómetro y límites de cuenta) y dónde personalizar perfil y pizarra de Inicio.

---

## 2. Definición de tono de voz

Español de Argentina (voseo), tono técnico, directo y sin adornos narrativos:

- **Trato:** segunda persona singular (`vos`, `tu cuenta`, `cargá`, `elegí`, `podés`) y primera persona plural solo para referirse al estudio cuando sea necesario.
- **Estilo:** frases cortas, concretas y funcionales. Explicar qué hace cada botón o pantalla sin metáforas ni texto de relleno.
- **Idioma:** 100% español Argentina en títulos, descripciones, alertas, errores y botones. Evitar anglicismos cuando exista un término claro en español (usar *Inicio*, *registro de tiempo*, *primeros pasos*, *vista previa*).
- **Qué evitar:** fórmulas de marketing, frases enfáticas, signos de exclamación innecesarios y texto narrativo extenso.

---

## 3. Tabla de contenidos general

| Pestaña | Objetivo | Información visible / accesible | Botones / funciones |
| --- | --- | --- | --- |
| **00. Login** | Validar el acceso de usuarios internos verificados y gestionar contraseñas. | Campos de correo y contraseña, mensajes de error o confirmación, pantalla de activación/recuperación de clave. | `Ingresar`, `¿Olvidaste tu contraseña?`, `Guardar contraseña`. |
| **Barra superior (Global)** | Dar acceso fijo a filtros, creación rápida de tareas, cronómetro y cuenta desde cualquier vista. | Fecha actual, filtro global por cliente, tarea activa, tiempo en curso (`00:00:00`), indicador de notificaciones sin leer, avatar del usuario (foto o iniciales con color). | Selector `Todos los clientes`, `+ Nueva tarea`, `Play / Stop` cronómetro, `Notificaciones` (marcar leída / descartar), menú lateral y cierre de sesión. |
| **01. Inicio** | Mostrar el resumen diario y los bloques configurados por cada usuario. | 3 KPIs base (`Horas registradas hoy`, `Balance semanal`, `Monto facturable mes total`), KPIs propios activos, `Tareas para hoy`, `Total de asignaciones`, `Calendario reducción`, `Tareas vencidas / urgentes`, `Proyecto avance`, `Dependencias cliente`. | `+ Nueva tarea`, `Personalizar inicio`, completar tarea (checkbox), `Play` rápido por tarea, `Ver todos` (proyectos). |
| **02. Tiempo día** | Registrar y editar las horas trabajadas por día. | Totales del día, semana y mes facturable; selector de fecha; cronómetro activo; listado de registros del día con proyecto, etiqueta, horario, duración y tipo (facturable/interno). | Inicio rápido con historial de tareas, alternar `Facturable / Interno`, `+ Carga manual`, `Play / Stop`, editar registro, navegar fechas (`←` / `Hoy` / `→`). |
| **03. Proyectos** | Crear y administrar proyectos, su modalidad de cobro, etapas y horas. | KPIs (`Activos / completados`, `Horas consumidas`, `Sobre su límite`), tabla con código (`PRY-####`), cliente, modalidad/importe, tareas, avance, horas vs límite y estado. Ficha con etapas, tareas y valor efectivo por hora. | `+ Nuevo proyecto` (tarifa configurable opcional + sugerencia de tarifas anteriores del cliente + plantilla de etapas opcional), buscador, filtros por cliente/estado/modalidad, `Ver ficha`. |
| **04. Calendario** | Consultar entregas, fechas límite y bloqueos en grilla mensual. | Grilla mensual con tareas ubicadas por fecha y estado (`Al día`, `Dep. cliente`, `Urgente`, `Vencida`), listado de `Entregas del mes` y `Próximos hitos / bloqueos`. | `+ Nuevo hito / tarea`, cambiar mes (`←` / `Hoy` / `→`), seleccionar día, filtrar por responsable y por proyecto. |
| **05. Clientes** | Administrar clientes activos y prospectos por separado. | KPIs (`Cuentas activas + prospectos`, `Horas acumuladas`, `Proyectos asociados`). Pestaña **Clientes activos** (`CLI-####`, rubro, CUIT, proyectos, tareas, horas, estado) y pestaña **Prospectos (Clientes rápidos)** con datos de contacto y estado de conversión. | `+ Nuevo cliente` / `+ Nuevo cliente rápido`, cambiar pestaña `Clientes activos` / `Prospectos`, buscador, filtro por rubro, `Ver ficha`, `Editar`, `Convertir a cliente`. |
| **06. Presupuestos** | Crear, editar, emitir en PDF y seguir cotizaciones comerciales. | KPIs (`Tasa de conversión`, `Cotizado en el mes`, `Pendientes de aprobación`), tabla con número correlativo (`PRES-YYYY-####`), destinatario, fecha, total ARS y estado (`Borrador`, `Enviado`, `Aprobado`, `Rechazado`). | `+ Nuevo presupuesto` (cliente existente, cliente nuevo o cliente rápido, ítems y T&C), buscador y filtros, `Generar PDF / Ver PDF`, cambiar estado, `Convertir` (prospecto a cliente), `Duplicar`. |
| **07. Facturación/reportes** | Consultar horas, rentabilidad mensual y archivos del legajo documental. | Tabla mensual agrupable por proyecto, cliente o tipo de hora (horas totales, facturables, valor efectivo/hora, monto proyectado y estado de límite). Lista de documentos (`Factura`, `Recibo`, `Contrato`, `Presupuesto`, `Brief`, `Otro`). | Selector de mes, agrupar por `Proyecto` / `Cliente` / `Tipo de hora`, exportar `CSV`, `+ Subir comprobante`, `Ver / Descargar` (enlace privado). |
| **08. Perfil** | Configurar datos personales, avatar, jornada laboral y correos de acceso. | Código de usuario (`USR-####`), vista previa del avatar, paleta de 15 colores de avatar, nombre, iniciales, horario laboral, zona horaria, casilla de reporte diario por correo y lista de correos asociados (hasta 2). | `Subir / Cambiar / Quitar foto`, elegir color de avatar, `Guardar cambios`, `Agregar correo`, `Reenviar validación`, `Quitar` correo alternativo, `Probar reporte de cierre ahora`, botón de reapertura del tutorial *(a agregar)*, `Cerrar sesión`. |
| **09. Configuración** | Editar la pizarra de Inicio, plantillas de proyecto, KPIs propios y auditoría. | **Pizarra de Inicio** (Zona 1 franja superior + Zona 2 columnas 1–4 en grilla de 12 columnas + `Vista previa en vivo` + bloques ocultos), **Plantillas de proyecto**, **Indicadores personalizados** y **Historial de cambios (Auditoría)**. | `Editar pizarra / Vista previa en vivo`, arrastrar bloques, `+ Agregar / Eliminar columna`, cambiar anchos, `Guardar pizarra`, `Restaurar por defecto`, ABM de plantillas y KPIs, filtrar auditoría, botón de reapertura del tutorial *(a agregar)*. |

---

## 4. Información crítica y estrictamente necesaria

1. **Acceso verificado:** solo ingresan usuarios invitados con cuenta validada. Cada usuario puede registrar un máximo de **2 correos electrónicos** (1 principal + 1 alternativo con validación individual por mail) y acceder con cualquiera de los dos usando la misma contraseña.
2. **Clientes vs Prospectos:** los **Clientes** son cuentas activas; los **Prospectos (Clientes rápidos)** son contactos previos para presupuestar que pueden convertirse en cliente en un clic.
3. **Tarifas en Proyectos:** los clientes no tienen valor hora fijo. Cada proyecto tiene tarifa configurable opcional (`Valor hora` con sugerencias históricas del cliente, o `Valor fijo` donde las horas miden rentabilidad sin alterar el monto).
4. **Cronómetro en servidor:** al iniciar tiempo con `Play`, el conteo queda guardado en el servidor aunque se cierre el navegador. A las `18:30` (lunes a viernes) se genera el resumen de cierre en el sistema y por correo (desactivable desde Perfil).
5. **Trazabilidad y bloqueos por rol:** cada registro tiene código único (`USR-`, `CLI-`, `PRY-`, `TAR-`, `PRES-`) y todos los cambios quedan en **Auditoría**. Los presupuestos **Aprobados** y el borrado de archivos del legajo están restringidos al rol `Administrador`.
6. **Personalización individual:** el avatar (foto o color) en **Perfil** y la **Pizarra de Inicio** en **Configuración** se guardan por usuario sin afectar la vista de otros integrantes.

---

## 5. Diagrama de recorrido inicial resumido

> En cada paso del recorrido se muestra un resumen breve del módulo y un **repaso rápido de sus botones principales**, sin entrar en detalle de formularios ni reglas secundarias.

### Secuencia lineal

`00. Login` -» `01. Inicio (mapa general + barra superior)` -» `02. Clientes y Presupuestos (botones principales)` -» `03. Proyectos y Calendario (botones principales)` -» `04. Tiempo día y Cronómetro (botones principales)` -» `05. Perfil y Configuración (personalización + dónde reabrir el tutorial)` -» `Fin (no vuelve a mostrarse automáticamente)`

### Diagrama de flujo

```mermaid
flowchart LR
  A["00. Login verificado"] --> B{"¿Tutorial ya\ncompletado?"}
  B -- "Sí" --> Z["01. Inicio"]
  B -- "No (1er ingreso)" --> P1["Paso 1 · Inicio y\nBarra superior"]
  P1 --> P2["Paso 2 · Clientes y\nPresupuestos"]
  P2 --> P3["Paso 3 · Proyectos y\nCalendario"]
  P3 --> P4["Paso 4 · Tiempo día\ny Cronómetro"]
  P4 --> P5["Paso 5 · Perfil,\nConfiguración y reapertura"]
  P5 --> Z
  P1 -. "Saltar / Esc" .-> Z
  P2 -. "Saltar / Esc" .-> Z
  P3 -. "Saltar / Esc" .-> Z
  P4 -. "Saltar / Esc" .-> Z
  Z -. "Botón en Perfil /\nConfiguración" .-> P1
```

---

## 6. Planificación y estructura del recorrido de primeros pasos

- **Activación única automática:** se abre automáticamente solo en el primer ingreso de cada usuario si `profiles.onboarding_completed_at IS NULL`.
- **Cierre definitivo automático:** al terminar el último paso o al tocar `Saltar` / `Esc`, se guarda `profiles.onboarding_completed_at = now()` y **no vuelve a aparecer automáticamente** en futuros inicios de sesión (sin casilla de confirmación).
- **Reapertura manual:** habrá un botón explícito **`Ver tutorial de primeros pasos`** en **Perfil** y en **Configuración** para volver a abrirlo en cualquier momento.
- **Cierre explícito del paso final:** la última alerta del recorrido (Paso 5) indica exactamente dónde está ese botón para volver a ver el tutorial cuando se necesite.
- **Nivel de profundidad por paso:** cada paso presenta el propósito de la pantalla y hace un **recorrido rápido por sus botones principales** (2 a 4 acciones clave), sin abrir modales ni explicar campos internos.
- **Compatibilidad con estado vacío:** funciona desde el día 0 con la base de datos vacía y no crea registros de prueba.

---

## 7. Formato de la pestaña

- **Componente:** modal / nota popup flotante (`max-width: 560px`, fondo `#FFFFFF`, borde `1px solid rgba(91,51,33,0.16)`, `border-radius: 20px`, backdrop `rgba(30,30,30,0.32)`).
- **Cabecera:**
  - Etiqueta superior: `PRIMEROS PASOS · ERP ESTUDIO VUNÉ` + botón `Saltar` (`×`).
  - Barra de **5 pestañas clickeables** (`1. Inicio`, `2. Clientes`, `3. Proyectos`, `4. Tiempo`, `5. Cuenta`). Pestaña activa en `#1E1E1E` con texto `#F6F3EC`; inactivas en `#F7F7F4`.
- **Cuerpo:**
  - Indicador `Paso X de 5` + título breve (`Averia Gruesa Libre`, `24px`).
  - Descripción directa en 1–2 líneas (`Inter`, `14px`).
  - Lista compacta **"Botones principales"** (2 a 4 ítems con el nombre exacto del botón en pantalla y su acción en una línea corta).
  - Nota breve de regla clave (solo si aplica al paso, en caja `#F6F3EC`).
- **Pie de tarjeta:**
  - Izquierda: vacío en pasos 1–4; en el Paso 5, nota fija indicando que el tutorial se puede reabrir desde **Perfil** o **Configuración**.
  - Derecha: `← Anterior` y `Siguiente →` (en Paso 5: `Finalizar`).
- **Señalización visual (desktop `>= 1024px`):** resalte sutil en `#32C8E1` sobre la sección correspondiente del menú lateral o barra superior mientras está activo ese paso.

---

## 8. Tabla de alertas

| Paso | Pestaña | Enfoque |
| --- | --- | --- |
| **1** | **Inicio y Barra superior** | Ubicación general del sistema y repaso rápido de los botones fijos superiores (`Todos los clientes`, `+ Nueva tarea`, cronómetro y `Notificaciones`). |
| **2** | **Clientes y Presupuestos** | Repaso rápido de `+ Nuevo cliente`, `Prospectos (Clientes rápidos)`, `+ Nuevo presupuesto`, `Generar PDF` y `Convertir a cliente`. |
| **3** | **Proyectos y Calendario** | Repaso rápido de `+ Nuevo proyecto` (tarifa configurable opcional y plantillas), `Ver ficha`, y vista de entregas/bloqueos en `Calendario`. |
| **4** | **Tiempo día y Facturación/reportes** | Repaso rápido de `Play / Stop` en servidor, `+ Carga manual`, `Facturable / Interno`, reporte diario de cierre (`18:30`) y exportación/legajo en `Facturación/reportes`. |
| **5** | **Perfil y Configuración** | Repaso rápido de foto/color de avatar, límite de **2 correos**, `Pizarra de Inicio` y aviso explícito de dónde está el botón para volver a ver el tutorial. |

---

## 9. Textos del paso a paso

### 1. Inicio y barra superior
> **Pestaña:** `1. Inicio`

**Título:** Vista general y barra superior  
**Descripción:**  
El ERP conecta cinco módulos en orden: **Clientes**, **Presupuestos**, **Proyectos**, **Tiempo día** y **Facturación/reportes**. En **Inicio** ves el resumen diario del estudio.

**Botones principales:**
- **`Todos los clientes`** (barra superior): filtra todas las vistas por un cliente puntual.
- **`+ Nueva tarea`**: crea una tarea desde cualquier pantalla.
- **`Play / Stop`** (barra superior): inicia o detiene el cronómetro en vivo.
- **`Notificaciones`** (campanita): muestra alertas del día y avisos de cierre.
- **`Personalizar inicio`**: abre el editor de columnas y bloques del Inicio.

**Controles:** `Saltar` · `Siguiente →`

---

### 2. Clientes y Presupuestos
> **Pestaña:** `2. Clientes`

**Título:** Clientes, prospectos y presupuestos  
**Descripción:**  
En **Clientes** se separan las cuentas activas de los contactos rápidos. En **Presupuestos** se arman y emiten las cotizaciones.

**Botones principales:**
- **`+ Nuevo cliente`**: da de alta un cliente activo (`CLI-`) sin tarifa fija.
- **`Prospectos (Clientes rápidos)`**: permite cargar contactos para cotizar sin mezclarlos con clientes activos.
- **`+ Nuevo presupuesto`**: crea una cotización correlativa (`PRES-`) con ítems y términos.
- **`Generar PDF / Ver PDF`**: guarda el presupuesto en el legajo y abre el archivo.
- **`Convertir a cliente`**: pasa un prospecto aprobado a cliente activo.

**Regla:** los presupuestos marcados como **Aprobado** quedan bloqueados y solo puede editarlos el rol `Administrador`.

**Controles:** `← Anterior` · `Siguiente →`

---

### 3. Proyectos y Calendario
> **Pestaña:** `3. Proyectos`

**Título:** Proyectos, tarifas y entregas  
**Descripción:**  
Cada proyecto tiene tarifa configurable opcional (`Valor hora` o `Valor fijo`) y agrupa etapas y tareas. Las fechas límite se reflejan automáticamente en **Calendario**.

**Botones principales:**
- **`+ Nuevo proyecto`**: define cliente, modalidad de cobro, límite de horas opcional y plantilla de etapas.
- **`Ver ficha`**: muestra etapas, tareas, horas consumidas y valor efectivo por hora del proyecto.
- **`Calendario` → `+ Nuevo hito / tarea`**: agrega entregas o bloqueos de cliente directamente sobre una fecha.
- **Filtros de `Calendario`**: filtran la grilla mensual por responsable o por proyecto.

**Controles:** `← Anterior` · `Siguiente →`

---

### 4. Tiempo día y Facturación/reportes
> **Pestaña:** `4. Tiempo`

**Título:** Registro de tiempo y reportes  
**Descripción:**  
El cronómetro corre en el servidor: si iniciás una tarea con `Play`, sigue contando aunque cierres la pestaña. En **Facturación/reportes** se consolidan las horas y los comprobantes.

**Botones principales:**
- **Inicio rápido / `+ Carga manual`** (`Tiempo día`): inicia un registro desde el historial o carga bloques pasados.
- **`Facturable / Interno`**: define si el tiempo suma al cálculo facturable.
- **Agrupar / Exportar `CSV`** (`Facturación/reportes`): resume rentabilidad mensual por proyecto, cliente o tipo de hora.
- **`+ Subir comprobante`**: guarda facturas, recibos, contratos o briefs en el legajo privado.

**Regla:** de lunes a viernes a las **18:30** se envía el resumen diario de cierre (configurable en **Perfil**).

**Controles:** `← Anterior` · `Siguiente →`

---

### 5. Perfil y Configuración
> **Pestaña:** `5. Cuenta`

**Título:** Tu perfil, tu pizarra y cómo volver a esta guía  
**Descripción:**  
Cada usuario configura su propia cuenta y ordena su vista de Inicio sin modificar la del resto del equipo.

**Botones principales:**
- **`Subir foto` / Paleta de 15 colores** (`Perfil`): cambia el avatar de tu usuario.
- **`Agregar correo`** (`Perfil`): permite asociar hasta **2 correos** (1 principal + 1 alternativo con validación por mail).
- **`Pizarra de Inicio`** (`Configuración`): permite arrastrar bloques, armar columnas y usar **`Vista previa en vivo`** antes de guardar.
- **`Plantillas de proyecto` e `Indicadores personalizados`** (`Configuración`): crean recorridos de etapas y KPIs propios sin código.

**Para volver a ver este tutorial:** al finalizar, esta guía no vuelve a aparecer automáticamente. Cuando quieras consultarla de nuevo, entrá a **Perfil** o **Configuración** y tocá el botón **`Ver tutorial de primeros pasos`**.

**Controles:** `← Anterior` · `Finalizar`
