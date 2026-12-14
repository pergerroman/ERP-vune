# ERP Estudio Vuné — Recorrido de Primeros Pasos (Onboarding)

> **Estado:** Planificación y registro documental (aún no implementado en código).  
> **Alcance:** Inducción inicial liviana para nuevos integrantes del equipo interno (`designer` / `admin`) al ingresar por primera vez al ERP.

---

## 1. Objetivo del recorrido

Acompañar a cualquier integrante del equipo en su **primer ingreso al ERP de Estudio Vuné** para que, en menos de 2 minutos, entienda:

1. **Cómo se conectan las piezas del estudio** dentro del sistema (`Clientes/Prospectos → Presupuestos → Proyectos → Tareas y Tiempo → Facturación/Reportes`).
2. **Dónde queda cada cosa** y cuáles son las 4–5 reglas operativas que evitan errores desde el primer día.
3. **Cómo adaptar el espacio propio** (foto o color de avatar, correos, jornada laboral y pizarra de Inicio) sin depender de soporte técnico.

> **Qué NO es este recorrido:** no es un manual técnico ni un tour botón por botón. Es una guía de **primeros pasos** breve, saltable y reabrible cuando haga falta.

---

## 2. Definición de tono de voz

Alineado a la identidad verbal de **Estudio Vuné** (español de Argentina / rioplatense):

- **Persona y trato:** primera persona plural para el estudio (*"trabajamos"*, *"ordenamos"*) y segunda persona singular informal con voseo natural (*"vos"*, *"tu espacio"*, *"elegí"*, *"cargá"*, *"mirá"*).
- **Actitud:** cercana, serena, clara y directa. Habla de igual a igual entre colegas de estudio.
- **Estructura de cada mensaje:**
  1. Nombrar para qué sirve la sección en una frase concreta.
  2. Aclarar la regla clave o el detalle útil (si corresponde).
  3. Cerrar con una acción concreta y de baja fricción.
- **Verbos concretos antes que abstracciones:** *cargar, ordenar, medir, armar, convertir, registrar, ajustar*.
- **Qué evitar estrictamente:**
  - Jerga corporativa o inflada (*"soluciones 360"*, *"potenciar productividad"*, *"flujo óptimo"*).
  - Anglicismos innecesarios cuando existe una opción natural en español (evitar *dashboard*, *workspace*, *tracking*, *onboarding* en textos visibles al usuario; usar *Inicio*, *espacio de trabajo*, *registro de tiempo*, *primeros pasos*).
  - Signos de exclamación repetidos, urgencia artificial o mensajes de error en inglés.

---

## 3. Tabla de contenidos general

| Pestaña | Objetivo | Información visible / accesible | Botones / funciones |
| --- | --- | --- | --- |
| **00. Login** | Validar identidad del equipo interno y activar cuentas nuevas o recuperar contraseñas. | Formulario de acceso (correo y contraseña), estado de validación de enlaces de invitación, recuperación o correo alternativo. | `Ingresar`, `¿Olvidaste tu contraseña?`, `Guardar contraseña` (flujo invitación/recuperación). |
| **Barra superior (Global)** | Dar acceso permanente a acciones rápidas y contexto del día desde cualquier pantalla. | Fecha actual (`es-AR`), filtro global por cliente, tarea en curso, reloj en vivo (`00:00:00`), indicador de notificaciones sin leer, avatar del usuario (foto o iniciales con color elegido). | Selector `Todos los clientes`, `+ Nueva tarea`, `Play / Stop` cronómetro en vivo, `Notificaciones` (campanita + marcar leída / descartar), menú/acceso de sesión y navegación lateral fija. |
| **01. Inicio** | Mostrar el pulso diario del estudio y el resumen operativo personalizable de cada usuario. | 3 KPIs individuales (`Horas registradas hoy`, `Balance semanal`, `Monto facturable mes total`), KPIs propios activos, `Tareas para hoy`, `Total de asignaciones`, `Calendario reducción`, `Tareas vencidas / urgentes`, `Proyecto avance`, `Dependencias cliente`. | `+ Nueva tarea`, `Personalizar inicio` (atajo a la pizarra en Configuración), checkbox de completar tarea, `Play` rápido por tarea, `Ver todos` (proyectos). |
| **02. Tiempo día** | Registrar, revisar y corregir la jornada diaria de trabajo (en vivo o manual). | KPIs del día/semana/mes facturable, selector de fecha (`Hoy`, días anteriores/siguientes), cronómetro activo en vivo, listado cronológico de registros con proyecto, etiqueta, duración y estado facturable. | Arranque rápido con historial de tareas, alternar `Facturable / Interno`, `+ Carga manual`, `Play / Stop`, editar registro, cambiar fecha (`←` / `Hoy` / `→`). |
| **03. Proyectos** | Gestionar los proyectos activos del estudio, sus modalidades de cobro, etapas y rentabilidad. | KPIs (`Activos / completados`, `Horas consumidas`, `Sobre su límite`), tabla con código trazable (`PRY-####`), cliente, modalidad (`Valor hora` o `Valor fijo`), tareas, porcentaje de avance, horas vs límite y estado. Ficha detallada con etapas, tareas y valor efectivo por hora. | `+ Nuevo proyecto` (con sugerencias automáticas de tarifas históricas del cliente y carga opcional de plantilla de etapas), buscador, filtros por cliente / estado / modalidad, `Ver ficha`. |
| **04. Calendario** | Visualizar entregas, vencimientos y bloqueos del estudio en formato mensual. | Grilla mensual con días, tareas ubicadas por fecha de inicio/vencimiento y semáforo visual (`Al día`, `Dep. cliente`, `Urgente`, `Vencida`), listado de `Entregas del mes` y `Próximos hitos / bloqueos`. | `+ Nuevo hito / tarea`, navegación mensual (`←` / `Hoy` / `→`), selección de día, filtros por responsable y por proyecto. |
| **05. Clientes** | Administrar la base activa de clientes y, por separado, los prospectos comerciales. | KPIs (`Cuentas activas + prospectos`, `Horas acumuladas`, `Proyectos asociados`). Pestaña **Clientes activos** (`CLI-####`, rubro, CUIT, proyectos, tareas, tiempo, estado — *sin tarifa hora*) y pestaña **Prospectos (Clientes rápidos)** con contacto y estado de conversión. | `+ Nuevo cliente` / `+ Nuevo cliente rápido`, cambio de pestaña `Clientes activos` / `Prospectos`, buscador, filtro por rubro, `Ver ficha`, `Editar`, `Convertir a cliente`. |
| **06. Presupuestos** | Crear, seguir, emitir y resguardar cotizaciones comerciales para clientes o prospectos. | KPIs (`Tasa de conversión`, `Cotizado en el mes`, `Pendientes de aprobación`), tabla correlativa (`PRES-YYYY-####`), destinatario (cliente o cliente rápido), fecha, total ARS, estado (`Borrador`, `Enviado`, `Aprobado`, `Rechazado`) y bloqueo visual de aprobados para `designer`. | `+ Nuevo presupuesto` (para cliente existente, nuevo cliente o cliente rápido, con ítems + T&C), buscador y filtros, `Generar PDF / Ver PDF`, cambiar estado, `Convertir` (prospecto a cliente), `Duplicar`. |
| **07. Facturación/reportes** | Medir rentabilidad real del estudio y centralizar el legajo documental. | Resumen mensual agrupable por proyecto, cliente o tipo de hora (horas totales, facturables, valor efectivo por hora, monto proyectado y semáforo de límite). Legajo documental (`Factura`, `Recibo`, `Contrato`, `Presupuesto`, `Brief`, `Otro`) con filtros por tipo y cliente. | Selector de mes, agrupación (`Proyecto` / `Cliente` / `Tipo de hora`), exportar `CSV`, `+ Subir comprobante`, `Ver / Descargar` (URL firmada privada). |
| **08. Perfil** | Personalizar identidad del usuario, jornada laboral, correos de acceso y aviso diario. | Código trazable (`USR-####`), vista previa del avatar (foto o iniciales), paleta de 15 colores de avatar, datos personales, horario laboral (`09:00–18:30`), zona horaria, estado del reporte diario por correo y lista de correos asociados (hasta 3, con estado `Principal` / `Verificado` / `Pendiente`). | `Subir / Cambiar / Quitar foto`, selector de 15 colores de avatar, `Guardar cambios`, `Agregar correo`, `Reenviar validación`, `Quitar` correo alternativo, `Probar reporte de cierre ahora`, `Cerrar sesión`. |
| **09. Configuración** | Personalizar la pizarra de Inicio, crear plantillas de etapas, armar KPIs propios y auditar cambios. | **Pizarra de Inicio** (Zona 1 franja superior + Zona 2 columnas 1–4 sobre grilla de 12 columnas + `Vista previa en vivo` + bloques ocultos), **Plantillas de proyecto** (constructor visual de etapas), **Indicadores personalizados** (constructor sin código + vista previa), **Historial de cambios (Auditoría)**. | `Editar pizarra / Vista previa en vivo`, arrastrar bloques, `+ Agregar / Eliminar columna`, cambiar anchos, `Guardar pizarra`, `Restaurar por defecto`, crear/editar/eliminar plantillas, crear/activar/eliminar KPIs, filtrar auditoría por tabla y acción. |

---

## 4. Información crítica y estrictamente necesaria

Solo 6 reglas que cualquier usuario debe tener claras desde el primer día:

1. **Acceso verificado obligatorio:** nadie accede a datos del estudio sin cuenta invitada y validada. Cada usuario puede cargar hasta **3 correos** en Perfil (los nuevos requieren validación individual por mail) y entrar con cualquiera de los verificados usando la misma contraseña.
2. **Cliente ≠ Prospecto:** los **Clientes** son cuentas activas del estudio; los **Prospectos (Clientes rápidos)** sirven para presupuestar sin ensuciar la base activa y se convierten a cliente en un clic cuando aprueban.
3. **La tarifa vive en el Proyecto, no en el Cliente:** cada proyecto define si es **Valor hora** (el sistema sugiere tarifas usadas antes con ese cliente) o **Valor fijo** (las horas miden rentabilidad real sin alterar el importe pactado).
4. **El cronómetro corre en el servidor:** si tocás `Play` en la barra superior o en una tarea, el tiempo sigue corriendo aunque cierres la pestaña o cambies de dispositivo. Al cierre de la jornada (`18:30`) recibís un resumen en el sistema y por correo (desactivable en Perfil).
5. **Registros cerrados y trazabilidad:** cada cliente (`CLI-`), proyecto (`PRY-`), tarea (`TAR-`), usuario (`USR-`) y presupuesto (`PRES-`) tiene código único y cada cambio queda en **Auditoría**. Los presupuestos **Aprobados** y el borrado de documentos quedan protegidos para el rol `Administrador`.
6. **Tu vista es tuya:** cada integrante puede elegir su foto o color de avatar en **Perfil** y reordenar las columnas y bloques de su **Inicio** desde **Configuración** sin afectar la vista del resto del equipo.

---

## 5. Diagrama de recorrido inicial resumido

### Secuencia lineal resumida

`00. Login (verificado)` -» `01. Inicio (Bienvenida · mapa del estudio)` -» `02. Clientes y Presupuestos (cómo entra el trabajo)` -» `03. Proyectos y Tareas (modalidades, etapas y dependencias)` -» `04. Tiempo día y Barra superior (cronómetro en vivo + cierre 18:30)` -» `05. Perfil y Configuración (avatar, correos y pizarra propia)` -» `Fin · Listo para operar (cierre + acceso permanente desde "? Primeros pasos")`

### Flujo visual con salidas opcionales

```mermaid
flowchart LR
  A["00. Login verificado"] --> B{"¿Ya completó\nPrimeros pasos?"}
  B -- "Sí" --> Z["01. Inicio (uso normal)"]
  B -- "No (1er ingreso)" --> P1["Paso 1 · Bienvenida\n(Inicio)"]
  P1 --> P2["Paso 2 · Clientes y\nPresupuestos"]
  P2 --> P3["Paso 3 · Proyectos\ny Tareas"]
  P3 --> P4["Paso 4 · Cronómetro\ny Tiempo día"]
  P4 --> P5["Paso 5 · Perfil y\nPizarra propia"]
  P5 --> Z
  P1 -. "Saltar / Esc" .-> Z
  P2 -. "Saltar / Esc" .-> Z
  P3 -. "Saltar / Esc" .-> Z
  P4 -. "Saltar / Esc" .-> Z
  Z -. "Reabrir cuando quiera\n(? Primeros pasos)" .-> P1
```

---

## 6. Planificación y estructura del recorrido de primeros pasos

### Arquitectura funcional (para cuando se apruebe implementar)
- **Disparador automático (1 sola vez):** se muestra al primer ingreso de cada usuario verificado si `profiles.onboarding_completed_at IS NULL`.
- **Persistencia individual en Supabase:** nueva columna `profiles.onboarding_completed_at timestamptz` (nula por defecto). Cada integrante (Román, Luana o futuros usuarios) guarda su propio estado sin afectar a los demás.
- **No intrusivo y libre:**
  - El usuario puede avanzar con `Siguiente →`, volver con `← Anterior`, saltar directo a cualquier pestaña (`1..5`) o cerrar en cualquier momento con `Saltar` o tecla `Esc`.
  - Casilla `"No volver a mostrar al iniciar"` marcada por defecto al finalizar o saltar, con posibilidad de dejarla desmarcada si quiere verlo de nuevo la próxima vez.
- **Reapertura permanente:** botón discreto **`? Primeros pasos`** al pie del menú lateral (junto a Perfil / Configuración) para consultar el resumen cuando haga falta sin depender de soporte.
- **Sin acoplamiento a datos cargados:** funciona igual de bien con el ERP vacío (día 0) que con proyectos en marcha; nunca crea datos ficticios ni modifica registros reales.

### Duración y carga cognitiva objetivo
- **Cantidad de pasos:** 5 pestañas cerradas (máximo 50–65 palabras por nota).
- **Tiempo total estimado:** 60 a 90 segundos de lectura tranquila.
- **Idioma:** 100% español Argentina, sin términos técnicos ni texto en inglés.

---

## 7. Formato de la pestaña

### Anatomía visual (sistema Vuné)
- **Contenedor:** `<dialog>` o tarjeta flotante (`max-width: 560px`, `width: calc(100vw - 2rem)`, fondo `#FFFFFF`, borde `1px solid rgba(91,51,33,0.16)`, `border-radius: 20px`, sombra suave, backdrop translúcido `rgba(30,30,30,0.32)`).
- **Zona superior (Header + Pestañas):**
  - Kicker en mayúsculas sutiles (`11px`, tracking `.14em`, marrón `#5B3321`): `PRIMEROS PASOS · ERP ESTUDIO VUNÉ` + botón de cierre `Saltar` (`×`) a la derecha.
  - Barra de **5 pestañas navegables** tipo pill (`1. Mapa`, `2. Clientes`, `3. Proyectos`, `4. Tiempo`, `5. Tu espacio`). La pestaña activa usa negro Vuné (`#1E1E1E`) con texto crema (`#F6F3EC`); las demás, superficie sutil (`#F7F7F4`).
- **Zona central (Contenido de la nota):**
  - Indicador de progreso breve (`Paso X de 5`) + píldora del módulo señalado con acento celeste (`#32C8E1` suave) o verde oliva (`#979E6C` suave).
  - Título editorial en **Averia Gruesa Libre** (`26px`, compacto y directo).
  - Cuerpo en **Inter** (`14px`, interlineado `1.6`): máximo 1 párrafo breve o 2–3 viñetas concretas.
  - **Caja de tip rápido** opcional (fondo `#F6F3EC` crema Vuné, borde lateral `#BC5727` o `#32C8E1` de 3 px, 1 sola línea práctica).
- **Zona inferior (Footer de control):**
  - Izquierda: checkbox `"No volver a mostrar al iniciar"` (en el cierre o al saltar) y enlace opcional de atajo directo al módulo (`Ir a Clientes`, `Ir a Configuración`, etc.) que cierra la guía y navega allí.
  - Derecha: botones `← Anterior` (borde sutil) y `Siguiente →` / `Empezar a usar` (pill negro `#1E1E1E` / crema `#F6F3EC`).
- **Resaltado contextual (opcional en desktop `>= 1024px`):** mientras el paso está abierto, el ítem correspondiente del menú lateral (o el cronómetro en la barra superior en el Paso 4) recibe un borde/halo suave celeste `#32C8E1` para asociar visualmente la nota con su ubicación real. En móvil (`< 700px`), funciona como tarjeta centrada limpia sin desplazamiento forzado.

---

## 8. Tabla de alertas

| Paso | Pestaña | Enfoque |
| --- | --- | --- |
| **1** | **Inicio** *(Mapa general)* | Orientación rápida: explicar el circuito completo del estudio en el ERP (`Cliente → Proyecto → Tareas/Tiempo → Reporte`) y el filtro global por cliente en la barra superior. |
| **2** | **Clientes y Presupuestos** | Regla comercial clave: distinguir **Cliente activo** vs **Prospecto (Cliente rápido)**, cómo cotizar y convertir en un clic, y advertir que los presupuestos aprobados quedan bloqueados (solo `Admin`). |
| **3** | **Proyectos y Calendario** | Regla operativa clave: la tarifa (`Valor hora` o `Valor fijo`) vive en el **Proyecto** (no en el cliente), las etapas se arman con plantillas propias y las fechas/dependencias se reflejan en **Calendario**. |
| **4** | **Tiempo día y Cronómetro** | Hábito diario clave: usar el **Play/Stop** de la barra superior (corre en servidor aunque cierres la pestaña), cargar ajustes manuales en **Tiempo día** y revisar el **cierre automático de las 18:30**. |
| **5** | **Perfil y Configuración** | Apropiación del espacio: subir foto o elegir color de avatar (15 tonos), sumar hasta 3 correos verificados y armar la **Pizarra de Inicio** a medida (columnas, anchos y KPIs propios). |

---

## 9. Textos del paso a paso

### 1. Bienvenida — *Tu espacio de trabajo en Vuné*
> **Pestaña:** `1. Mapa` · **Módulo señalado:** `Inicio`

**Título:** Te damos la bienvenida al ERP de Estudio Vuné  
**Texto:**  
Acá ordenamos el día a día del estudio en un solo lugar. Todo sigue un recorrido simple: cargás un **Cliente** (o un **Prospecto**), creás un **Proyecto**, sumás **Tareas** con registro de **Tiempo**, y el sistema calcula avances, presupuestos y reportes automáticamente.

**Tip rápido:** Con el selector **Todos los clientes** de la barra superior podés filtrar de golpe todo lo que estás viendo.

**Botones:** `Saltar` · `Empezar recorrido →`

---

### 2. Clientes y Presupuestos — *Cómo entra el trabajo al estudio*
> **Pestaña:** `2. Clientes` · **Módulo señalado:** `Clientes` y `Presupuestos`

**Título:** Clientes activos, prospectos y presupuestos  
**Texto:**  
- **Clientes:** son las cuentas activas del estudio (con código `CLI-`, CUIT y rubro). Acá no se cargan tarifas fijas.  
- **Prospectos (Clientes rápidos):** te sirven para cotizar rápido sin mezclar consultas con clientes activos; cuando aprueban, los convertís a cliente en un clic.  
- **Presupuestos:** llevan numeración correlativa (`PRES-`), generan su PDF para el legajo y, una vez **Aprobados**, quedan protegidos contra edición accidental.

**Tip rápido:** Podés armar un presupuesto directo para un cliente rápido antes de darlo de alta como cliente formal.

**Botones:** `← Anterior` · `Ir a Clientes` *(opcional)* · `Siguiente →`

---

### 3. Proyectos, Tareas y Calendario — *Dónde vive cada tarifa y entrega*
> **Pestaña:** `3. Proyectos` · **Módulo señalado:** `Proyectos` y `Calendario`

**Título:** Proyectos por hora o valor fijo, con sus entregas  
**Texto:**  
Cada proyecto define cómo se cobra: **Valor hora** (el ERP te sugiere tarifas que ya usamos con ese cliente) o **Valor fijo** (las horas miden la rentabilidad real sin cambiar el importe pactado).  
Podés aplicar tus propias **plantillas de etapas** y marcar en cada tarea si está esperando material o feedback del cliente para verla destacada en **Inicio** y **Calendario**.

**Tip rápido:** Desde `+ Nueva tarea` en la barra superior podés crear una tarea nueva desde cualquier pantalla.

**Botones:** `← Anterior` · `Ir a Proyectos` *(opcional)* · `Siguiente →`

---

### 4. Tiempo día y Cierre — *El cronómetro corre en el servidor*
> **Pestaña:** `4. Tiempo` · **Módulo señalado:** `Cronómetro (barra superior)` y `Tiempo día`

**Título:** Medí tu jornada sin preocuparte por cerrar la pestaña  
**Texto:**  
Cuando tocás **Play** en la barra superior o en una tarea, el cronómetro queda corriendo en el servidor aunque cierres el navegador o cambies de computadora.  
En **Tiempo día** ves tu jornada completa, podés agregar bloques manuales y marcar qué horas son **facturables** o **internas**.

**Tip rápido:** De lunes a viernes a las **18:30** te llega un resumen de cierre con tus horas, tareas sin tiempo cargado y aviso si quedó el cronómetro andando.

**Botones:** `← Anterior` · `Ver Tiempo día` *(opcional)* · `Siguiente →`

---

### 5. Tu espacio — *Acomodá el ERP a tu manera*
> **Pestaña:** `5. Tu espacio` · **Módulo señalado:** `Perfil` y `Configuración`

**Título:** Personalizá tu perfil y tu pizarra de Inicio  
**Texto:**  
- En **Perfil** podés subir tu foto o elegir entre **15 colores** para tu avatar, ajustar tu horario laboral, gestionar tus correos de ingreso (hasta 3) y activar o pausar el correo de cierre diario.  
- En **Configuración** tenés tu **Pizarra de Inicio** para arrastrar bloques, armar columnas, previsualizar anchos en vivo y crear tus propios indicadores y plantillas de etapas.

**Tip rápido:** Cada integrante guarda su propia pizarra y perfil sin cambiar cómo ven el sistema los demás.

**Botones:** `← Anterior` · `Ir a mi Perfil` *(opcional)* · `Listo, empezar a usar`
