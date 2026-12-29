export const CHANGELOG_CATEGORIES = Object.freeze({
  novedades: Object.freeze({ label: 'Novedades', icon: 'rocket_launch', badgeClass: 'status-info' }),
  mejoras: Object.freeze({ label: 'Mejoras', icon: 'bolt', badgeClass: 'status-ok' }),
  arreglos: Object.freeze({ label: 'Arreglos', icon: 'build', badgeClass: 'status-warn' }),
});

export const changelog = [
  {
    id: 'optimizacion-carga-precarga-corte-horario-fase4-2026-12-29',
    date: '2026-12-29',
    title: 'Carga más rápida, precarga inteligente y corte horario en alertas',
    summary: 'Inicio más liviano con carga progresiva por vista, precarga al recorrer el menú lateral, caché optimizada de fuentes e íconos, mayor agilidad en Facturación y Ticketera, y ajuste horario para las alertas de cierre de jornada.',
    author: 'Equipo Vuné · IA',
    changes: {
      mejoras: [
        'Carga inicial más liviana y progresiva: el sistema abre directo en el tablero principal y difiere el resto de los módulos hasta que los necesitás.',
        'Precarga inteligente al pasar el cursor o enfocar las secciones del menú lateral para acelerar la navegación entre pantallas.',
        'Optimización de fuentes tipográficas, íconos acotados y caché de recursos para reducir el peso de descarga inicial y mejorar las visitas siguientes.',
        'Cálculo de rentabilidad consolidado en una sola consulta en Facturación y Reportes, junto con una ventana inicial de historial en tiempos que amplía automáticamente los meses anteriores al navegar.',
        'Creación en bloque de etapas y subtareas en proyectos nuevos, subida paralela de adjuntos en Ticketera y filtrado directo de alertas y notificaciones.',
      ],
      arreglos: [
        'Ajuste del corte horario diario según la zona horaria del usuario (por ejemplo, UTC-3 en Argentina) en las alertas de cierre de jornada, evitando desfasajes en las horas registradas del día.',
      ],
    },
  },
  {
    id: 'tiempo-real-ux-movil-ticketera-fase3-2026-12-29',
    date: '2026-12-29',
    title: 'Actualizaciones en vivo, mejoras móviles y Ticketera conectada',
    summary: 'Sincronización instantánea entre vistas y sesiones del equipo sin recargas destructivas, protección de borradores en modales, mejoras de uso en celular (360 px) y nuevas funciones en Ticketera.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Actualizaciones en vivo entre pestañas y sesiones del equipo para tareas, proyectos, clientes, tiempo, presupuestos, documentos, notificaciones y Ticketera.',
        'Vinculación opcional de tickets con cliente, proyecto y tarea mediante selectores en cascada y chips en tarjetas y cabecera.',
        'Identidad @Soporte en Ticketera con mención directa, autocompletado, filtro rápido «Solo @Soporte» y botón para marcar atención resuelta.',
        'Citas y respuestas directas a comentarios específicos en Ticketera con vista previa antes de enviar y salto al comentario citado.',
      ],
      mejoras: [
        'Renderizado incremental que conserva el foco de escritura, el desplazamiento en tablas y los diálogos o borradores de comentarios activos.',
        'Respeto consistente de la zona horaria del perfil en fechas, registros de tiempo, auditoría y Ticketera, evitando corrimientos de un día en fechas de calendario.',
        'Barra superior compacta en pantallas chicas (360 px), acceso a notificaciones desde el menú móvil, mayor área táctil en recuperación de contraseña y scroll horizontal controlado en tablas anchas.',
        'Refuerzo de contraste accesible AA+ en textos secundarios, etiquetas de advertencia y cronómetro activo.',
      ],
      arreglos: [
        'Protección contra cierre accidental al hacer clic fuera en modales de tareas y carga manual de tiempo, más limpieza de borradores previos al reabrir formularios de creación.',
        'Actualización en vivo de la conversación y adjuntos del ticket sin borrar un comentario en redacción ni perder la cita seleccionada.',
      ],
    },
  },
  {
    id: 'infraestructura-sudamerica-seguridad-2026-12-29',
    date: '2026-12-29',
    title: 'Infraestructura en Sudamérica y refuerzo integral de seguridad',
    summary: 'Migración de la infraestructura principal a Sudamérica para mejorar los tiempos de respuesta y actualización integral de controles de acceso, privacidad de archivos y validaciones.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Migración de la plataforma de datos a región Sudamérica para reducir la latencia y mejorar la estabilidad de conexión.',
      ],
      mejoras: [
        'Refuerzo de permisos por rol para proteger presupuestos aprobados, configuración compartida y registro de auditoría.',
        'Privacidad estricta en avatares y documentos con enlaces firmados temporales y validación de archivos al subir.',
        'Desacoplamiento de la configuración regional en tareas programadas para mayor resiliencia entre entornos.',
      ],
      arreglos: [
        'Protección en exportaciones CSV frente a fórmulas maliciosas y resguardo de cabeceras de seguridad en la aplicación.',
      ],
    },
  },
  {
    id: 'ticketera-jira-light-adjuntos-2026-12-28',
    date: '2026-12-28',
    title: 'Ticketera Jira-light, adjuntos privados y optimización de carga',
    summary: 'Rediseño de la Ticketera con flujo Jira-light, adjuntos privados en almacenamiento protegido, carga diferida por vista y saneamiento de contratos en documentos y facturación.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Rediseño Jira-light en la Ticketera con flujo extendido de estados, responsable asignado y participantes por ticket.',
        'Campos de reproducción para reportes de error (pasos, resultado esperado y resultado actual), resumen de resolución y motivos de cierre.',
        'Historial cronológico inmutable de cambios y notificaciones integradas para el seguimiento de tickets.',
        'Adjuntos privados en tickets y comentarios (capturas, imágenes, PDFs y documentos) con almacenamiento protegido.',
      ],
      mejoras: [
        'Carga diferida por vista (code-splitting) para agilizar la apertura inicial de la aplicación.',
        'Saneamiento de contratos en el servicio de documentos, la vista de Facturación y Reportes y los tokens visuales de feedback.',
      ],
      arreglos: [
        'Correcciones generales en el flujo de Ticketera respaldadas por nuevas pruebas automatizadas de tickets y regresiones.',
      ],
    },
  },
  {
    id: 'mejoras-integrales-drive-papelera-limites-2026-12-17',
    date: '2026-12-17',
    title: 'Mejoras integrales de operación, carpeta Drive y papelera de proyectos',
    summary: 'Paquete de 18 mejoras integrales en clientes, proyectos, tareas, tiempo y configuración compartida, incluyendo la primera versión de la Ticketera, papelera de 45 días y alertas por límite mensual.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Primera versión de la Ticketera interna, configuración compartida del estudio y preferencia de formato horario (24h o 12h) por usuario.',
        'Ficha ampliada de clientes con contacto, notas, responsable asignado, color identificador, límite mensual de horas y enlace a carpeta de Google Drive.',
        'Etapas como tareas madre con subtareas de un nivel, etiquetas en registros de tiempo, factor y estado facturable por defecto en proyectos, y plantillas con monto fijo sin valor hora.',
        'Papelera de proyectos con retención de 45 días, restauración, borrado definitivo y depuración automática programada.',
        'Alertas automáticas al alcanzar el 50% y el 75% del límite mensual de horas de un cliente.',
      ],
      mejoras: [
        'Nuevo selector de color reutilizable y actualización visual de los módulos principales (Inicio, Clientes, Proyectos, Tiempo, Calendario, Presupuestos, Facturación y Perfil).',
        'Consolidación de documentación operativa y configuración de flujos de trabajo del equipo.',
      ],
      arreglos: [
        'Exclusión de proyectos en papelera dentro de reportes, consultas y alertas automáticas.',
      ],
    },
  },
  {
    id: 'sidebar-unificado-hoja-mensual-comentarios-2026-12-17',
    date: '2026-12-17',
    title: 'Barra lateral unificada, hoja mensual y comentarios en Ticketera',
    summary: 'Unificación de la barra lateral de navegación, hoja mensual y tareas sin fecha en Tiempo, comentarios internos en Ticketera y enlace web en la ficha de clientes.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Hilo de comentarios internos dentro de cada ticket en la Ticketera.',
        'Vista de hoja mensual y soporte para tareas sin fecha en el módulo de Tiempo.',
        'Campo opcional de sitio web en el formulario y la ficha de clientes.',
      ],
      mejoras: [
        'Barra lateral de navegación unificada en toda la aplicación.',
      ],
      arreglos: [
        'Ajustes en la guía de primeros pasos y ampliación de pruebas de regresión sobre clientes, tiempo y Ticketera.',
      ],
    },
  },
  {
    id: 'acceso-verificado-y-editor-canvas-inicio-2026-12-14',
    date: '2026-12-14',
    title: 'Acceso verificado obligatorio y editor visual del lienzo de Inicio',
    summary: 'Eliminación definitiva del modo demo para exigir sesión autenticada y verificada, junto con un editor visual personalizado para la pantalla de Inicio.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Editor visual del lienzo de Inicio por usuario con columnas reales, anchos en grilla de 12 columnas y vista previa en vivo.',
        'Exigencia de correo verificado en la cuenta para todo acceso interno al sistema.',
      ],
      mejoras: [
        'Eliminación del modo demo y datos ficticios de respaldo para operar 100% con sesión autenticada.',
        'Localización completa de los mensajes de error de toda la interfaz al español de Argentina (es-AR).',
      ],
      arreglos: [
        'Aplicación correcta de la paleta de 15 colores en el fondo de avatar respetando contraste accesible WCAG.',
      ],
    },
  },
  {
    id: 'correos-multiples-personalizacion-perfil-2026-12-14',
    date: '2026-12-14',
    title: 'Correos verificados, personalización de perfil y suite de emails Vuné',
    summary: 'Soporte para correos alternativos verificados por usuario, acceso y recupero desde cualquiera de ellos, subida de avatar, suite de correos Vuné y permisos de base de datos.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Gestión de múltiples correos por usuario con verificación individual y flujo de invitación para definir contraseña.',
        'Inicio de sesión y restablecimiento de contraseña habilitados desde cualquier correo verificado del usuario.',
        'Personalización de perfil con subida de avatar y paleta de 15 colores de fondo.',
        'Suite de plantillas de correo con identidad Vuné (invitación, confirmación, enlace mágico, recupero, cambio de correo, verificación secundaria y reporte de fin de jornada).',
      ],
      mejoras: [
        'Traducción al español (es-AR) de errores de autenticación y servicios.',
      ],
      arreglos: [
        'Corrección de permisos sobre tablas y secuencias en la base de datos para la operación normal del equipo.',
      ],
    },
  },
  {
    id: 'guia-primeros-pasos-sidebar-responsive-2026-12-14',
    date: '2026-12-14',
    title: 'Guía interactiva de primeros pasos y barra lateral adaptable',
    summary: 'Recorrido interactivo de 5 pasos para nuevos ingresos del equipo y mejoras de navegación responsive en la barra lateral.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Guía interactiva de primeros pasos en 5 etapas con estado persistido por perfil de usuario.',
        'Tarjeta de bienvenida previa al paso 1 con opciones para iniciar la guía o saltar el tutorial.',
        'Navegación automática entre pestañas, tarjetas multipaso y efecto spotlight SVG para destacar elementos en vivo.',
        'Menú tipo cajón con botón hamburguesa en pantallas chicas y expansión al pasar el cursor en la barra lateral.',
      ],
      mejoras: [
        'Tarjetas de onboarding simplificadas reemplazando etiquetas inline de resaltado por enfoque visual directo.',
      ],
      arreglos: [
        'Rectificación del límite máximo de 2 correos por usuario en las validaciones del servidor y la configuración de perfil.',
      ],
    },
  },
  {
    id: 'lanzamiento-erp-vune-v1-2026-12-08',
    date: '2026-12-08',
    title: 'Lanzamiento inicial de ERP Estudio Vuné v1',
    summary: 'Puesta en marcha de la primera versión operativa del ERP con módulos completos de gestión, backend en Supabase con RLS, códigos rastreables, constructor de plantillas y KPIs, y alertas diarias.',
    author: 'Equipo Vuné · IA',
    changes: {
      novedades: [
        'Plataforma v1 con módulos de Inicio, Clientes, Proyectos, Tiempo, Calendario, Presupuestos, Facturación y Reportes, y Perfil.',
        'Backend seguro con almacenamiento privado para documentos, control de acceso por roles y registro de auditoría.',
        'Códigos rastreables inmutables en todos los servicios (usuarios, clientes, proyectos, tareas y presupuestos).',
        'Constructor visual de plantillas y KPIs con vista previa en vivo y diálogo de conversión de prospectos.',
        'Envío automático de alertas y resumen de fin de jornada (EOD), más generación de PDF de presupuestos.',
      ],
      mejoras: [
        'Unificación del archivo README canónico y ajustes iniciales de pulido visual y QA.',
      ],
      arreglos: [
        'Redondeo del porcentaje de conversión en KPIs y generación consistente de códigos rastreables en todos los servicios.',
      ],
    },
  },
];
