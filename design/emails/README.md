# Correos transaccionales del ERP

Plantillas HTML para los flujos de acceso y cierre de jornada de Estudio Vuné. Los enlaces de acción incluyen un enlace de respaldo visible para clientes que no procesen el botón.

| Archivo | Asunto sugerido | Preheader | Variables | Destino |
| --- | --- | --- | --- | --- |
| `invite.html` | Te invitamos al ERP de Estudio Vuné | Te invitamos a sumarte al espacio de trabajo interno de Estudio Vuné. | `{{ .ConfirmationURL }}`, `{{ .SiteURL }}` | Supabase Auth |
| `recovery.html` | Restablecé la contraseña de tu cuenta | Usá este enlace para elegir una contraseña nueva para tu cuenta. | `{{ .ConfirmationURL }}` | Supabase Auth |
| `confirmation.html` | Confirmá tu correo para activar tu cuenta | Confirmá tu correo para terminar de activar tu cuenta del ERP. | `{{ .ConfirmationURL }}` | Supabase Auth |
| `email-change.html` | Confirmá el cambio de tu correo principal | Confirmá que querés usar una nueva dirección como correo principal del ERP. | `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}` | Supabase Auth |
| `magic-link.html` | Tu enlace para acceder al ERP de Vuné | Entrá a tu cuenta del ERP con este enlace de acceso rápido. | `{{ .ConfirmationURL }}` | Supabase Auth |
| `verify-secondary-email.html` | Validá tu correo alternativo | Confirmá que podés recibir mensajes en la dirección alternativa. | `{{USER_NAME}}`, `{{EMAIL}}`, `{{VERIFY_URL}}` | Edge Function `manage-user-emails` |
| `eod-report.html` | Tu cierre de jornada · {{DATE}} | Resumen de la jornada: horas registradas, tareas pendientes y estado del cronómetro. | `{{TITLE}}`, `{{DATE}}`, `{{USER_NAME}}`, `{{USER_CODE}}`, `{{HOURS_LOGGED}}`, `{{BILLABLE_HOURS}}`, `{{TIMER_STATUS_LABEL}}`, `{{TIMER_STATUS_BG}}`, `{{TIMER_STATUS_FG}}`, `{{OVERDUE_COUNT}}`, `{{UNLOGGED_TASKS_HTML}}`, `{{APP_URL}}` | Edge Function `daily-workday-alerts` |

## Vista previa

Abrí `preview.html` directamente en un navegador para recorrer las siete plantillas, cambiar entre escritorio y móvil y copiar el HTML de la plantilla seleccionada. El preview usa datos de ejemplo y una ruta local al logotipo.
