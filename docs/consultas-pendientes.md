# Consultas Pendientes para Definir — ERP Estudio Vuné (v1)

Este documento reúne las decisiones de negocio, diseño, seguridad y operación que surgieron durante el avance autónomo para validarlas a tu regreso.

---

## 1. Seguridad y Credenciales (Prioridad Alta)

1. **Rotación de contraseña de DB expuesta en Drive (Doc 03 §5):** En el documento `03 - Modelo de Base de Datos y Seguridad` en Drive figura una contraseña de Supabase en texto plano. ¿Querés rotar la contraseña de la base de datos en el Dashboard de Supabase y eliminar esa línea del Google Doc?
2. **Usuarios reales en Supabase Auth (Román y Luana):** Las 12 tablas y el trigger `on_auth_user_created` ya están activos, pero `auth.users` y `public.profiles` aún están vacíos (0 filas). ¿Con qué emails y roles (`admin` / `designer`) querés dar de alta las cuentas iniciales?
3. **Envío de correos EOD (`daily-workday-alerts`):** La Edge Function y los jobs `pg_cron` (09:00 y 18:30 hora Argentina, L-V) ya están desplegados y crean las notificaciones in-app (campanita + pop-up) automáticamente. Para activar el envío por correo electrónico necesitamos:
   - Configurar los secrets `RESEND_API_KEY` y `RESEND_FROM_EMAIL` (ej. `erp@estudiovune.com`) en Supabase Edge Function Secrets.
   - ¿Preferís usar **Resend** con dominio `estudiovune.com` verificado u otro proveedor SMTP?
4. **Inicialización de Git / GitHub:** La carpeta local `/Users/pergerroman/Documents/GitHub/ERP-vune` todavía no tiene `.git` inicializado. ¿Querés que inicialicemos Git, hagamos el primer commit ordenado (sin `.env.local`) y lo conectemos a un repositorio privado en GitHub?

---

## 2. Reglas de Negocio a Cerrar (Doc 02 / `contexto.md`)

5. **Cronómetro (Flujo 6):**
   - Al iniciar una nueva tarea con el cronómetro corriendo, hoy detenemos automáticamente la anterior e iniciamos la nueva (una sola sesión activa por usuario). ¿Querés alguna alerta si un cronómetro supera X horas seguidas (ej. 4 h u 8 h) por reloj olvidado?
   - ¿Los diseñadores pueden editar libremente registros de tiempo de días cerrados o querés un bloqueo después de N días (solo editable por `admin`)?
6. **Presupuestos y T&C (Flujo 5):**
   - El prefijo actual en base de datos es `PRES-AAAA-####` (en `contexto.md` figuraba `PRE-AAAA-####` y en tu SQL `PRES-AAAA-####`). Confirmamos que queda `PRES-AAAA-####`, ¿verdad?
   - ¿Qué texto legal definitivo de **Términos y Condiciones** querés usar como plantilla por defecto en los presupuestos?
   - ¿Querés incluir estado `expired` (`Vencido`) además de `draft | sent | approved | rejected`, y una fecha de vigencia (`valid_until`) en la tabla `quotes`?
   - Hoy `generate-quote-pdf` genera un HTML imprimible/auto-contenible con estética Vuné guardado en `erp-documents` (listo para imprimir/guardar como PDF perfecto desde el navegador). ¿Necesitás generación binaria `.pdf` server-side (vía microservicio/Puppeteer/Gotenberg o API externa) para adjuntarlo directo por mail?
7. **Plantillas de etapas por defecto (`project_templates`):** ¿Querés que carguemos 3 o 4 plantillas semilla reales de Estudio Vuné (ej. *Identidad de Marca*, *Sitio Web*, *Packaging*, *Consultoría*) con sus etapas típicas?
8. **Notificaciones personalizadas por horario de cada perfil:** Los jobs `pg_cron` actuales corren a las `09:00` y `18:30` hora Argentina para todo el equipo interno. Si Román y Luana llegan a usar horarios distintos (`profiles.workday_start_time` / `workday_end_time`), podemos cambiar el cron para evaluar cada 15 minutos según el horario individual de cada perfil. ¿Te sirve así o con horario fijo del estudio alcanza para v1?

---

## 3. Diseño, Deploy y Siguiente Fase

9. **Pantalla de bienvenida / activación para usuarios invitados (Doc 02 Flujo 1):** Quedó marcada como pendiente de diseño. ¿Querés que la generemos en Stitch cuando empecemos a invitar colaboradores/clientes?
10. **Deploy productivo (Vercel):** Tenés el plugin/MCP de Vercel disponible. ¿Querés que despleguemos el frontend del ERP en Vercel (con protección o dominio interno ej. `erp.estudiovune.com`) una vez que cargues los dos usuarios en Supabase Auth?
11. **Sincronización con Drive:** Los archivos nuevos del repo (`docs/skills-instaladas.md`, `docs/consultas-pendientes.md`, `docs/backend-supabase.md`) quedaron listos en local y subimos el registro de skills y consultas a Drive. ¿Querés que los enlaces compartidos de Gemini/ChatGPT (`dBSGw615MZe5`, `pfFRCokhanjc`, `6b1787c0-...`) se archiven también en `docs/` si contienen decisiones adicionales que no estaban en Docs 01–03?
