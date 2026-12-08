# Web y producto digital

## Traducir, no clonar

La landing vigente prueba el sistema, pero no es una plantilla universal. Reutilizar su lógica —secuencia editorial, contraste, gesto interactivo, cierre conversacional— sólo cuando sirva al producto nuevo.

## Tokens de partida

Usar `assets/web/vune-tokens.css` como base opcional. Integrar sus valores al sistema existente del proyecto en lugar de mantener dos fuentes de verdad. No sobrescribir tokens ajenos sin revisar impacto.

## Arquitectura y contenido

- Construir primero una secuencia narrativa: entrada, contexto, propuesta, evidencia o servicios y siguiente acción.
- Mantener HTML semántico y separar estructura, estilos, comportamiento y activos según la arquitectura del proyecto de destino.
- Convertir patrones repetidos en componentes; evitar incrustar estilos o scripts dispersos si el proyecto ya tiene una convención.
- Priorizar rendimiento, carga progresiva de imagen y fallbacks para experiencias WebGL o intensivas.
- Mantener metadatos, idioma, canonical, social preview y datos estructurados coherentes con el sitio real; nunca copiar URLs ni analítica de la landing por defecto.

## Interacción

- Cada hover debe tener una respuesta equivalente por foco; en táctil, la acción importante debe permanecer visible.
- Adaptar composiciones a mobile. Un grupo de piezas superpuestas puede volverse carrusel horizontal con `scroll-snap`, no necesariamente una pila sin carácter.
- Respetar `prefers-reduced-motion` y no ocultar contenido esencial detrás de reveals.
- Considerar `100svh`/`100dvh`, safe areas, barras del navegador y overscroll. El color raíz y `theme-color` deben colaborar.
- Cuidar estados de carga, error, vacío y foco con la misma identidad que la portada.

## Expresión visual

- Una sección puede dominar con marrón, verde, celeste o crema; alternar campos crea recorrido.
- Reservar Averia para títulos con voz. Usar Inter para navegación, párrafos y controles.
- Aplicar rotaciones y desplazamientos mediante variables/tokens para que el sistema sea ajustable.
- Mantener radios amplios, botones tipo píldora y contraste fuerte cuando sean apropiados.
- El cursor cruz sólo pertenece a experiencias donde tiene sentido; no trasladarlo a formularios o aplicaciones densas.

## Calidad mínima

Probar escritorio y mobile, teclado, tacto, reducción de movimiento, contraste, saltos de layout y carga sin JavaScript cuando sea razonable. Verificar los datos de contacto y los enlaces externos antes de publicar.

No copiar de la landing: el ID de Google Tag Manager, el teléfono, los mensajes de WhatsApp, rutas, canonical, Three.js r128 ni decisiones de hosting, salvo que el proyecto sea efectivamente el sitio institucional y esos datos hayan sido confirmados.
