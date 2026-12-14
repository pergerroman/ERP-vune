# Arquitectura de Correos `@estudiovune.com` — ERP Estudio Vuné

Planificación de cuentas transaccionales (Resend) y casillas operativas (cPanel `mail.estudiovune.com`) para la etapa de testeo real y producción.

> **Importante:** Al verificar el dominio `estudiovune.com` en **Resend** (DKIM + SPF sobre subdominio `send`), Resend puede emitir desde **cualquier remitente `@estudiovune.com`** sin necesidad de crear una casilla física por cada dirección de solo-envío. Solo las direcciones que **reciben respuestas** necesitan casilla o reenviador (Forwarder) en cPanel.

---

## 1. Cuenta base inicial (a dar de alta primero)

| Dirección | Tipo | Uso en el ERP | Requiere casilla cPanel |
| --- | --- | --- | --- |
| `no_reply@estudiovune.com` | Transaccional (solo envío) | **Bienvenida al sistema**, invitaciones de Supabase Auth, verificación de email, restablecimiento de contraseña y avisos de configuración/seguridad. | Opcional (solo si querés casilla/auto-respuesta o SMTP fallback; con Resend verificado funciona directo como remitente). |

---

## 2. Listado completo de cuentas recomendadas (NO crear aún — para aprobar)

### A. Envío automático del ERP (vía Resend — sin casilla física obligatoria)
| Dirección | Propósito | Disparador en ERP |
| --- | --- | --- |
| `alertas@estudiovune.com` | Alertas operativas en tiempo real: tareas vencidas, dependencias bloqueadas por cliente, aviso de cronómetro olvidado (>4 h / >8 h) y notificaciones de sistema. | Edge Functions / `pg_cron` / eventos de `notifications`. |
| `reportes@estudiovune.com` | **Reporte diario de cierre de jornada (EOD 18:30 AR)**, resumen semanal de horas/rentabilidad y cierres mensuales. | `pg_cron` → `daily-workday-alerts` (`RESEND_FROM_EMAIL`). |
| `presupuestos@estudiovune.com` | Envío formal de presupuestos `PRES-AAAA-####` con PDF/anexo contractual y seguimiento comercial (`Reply-To` hacia el estudio). | Módulo Presupuestos (`generate-quote-pdf`) — fase comercial. |
| `auditoria@estudiovune.com` *(opcional)* | Alertas críticas exclusivas para el rol `admin` (modificación de presupuestos aprobados, borrado en legajo documental, fallas de Edge Functions/cron). | Triggers / monitoreo `admin`. |

### B. Casillas o alias con recepción real (cPanel — reciben correos entrantes)
| Dirección | Propósito | Recomendación cPanel |
| --- | --- | --- |
| `soporte@estudiovune.com` *(o `support@estudiovune.com`)* | Canal único para reportar bugs durante el testeo, recibir respuestas (`Reply-To`) de alertas del ERP y pedidos de ayuda de futuros usuarios/clientes. | **Casilla real o Forwarder** hacia Román / cuenta admin. |
| `admin@estudiovune.com` *(o `sistema@estudiovune.com`)* | **Usuario técnico `admin` en Supabase Auth** (la 3ra cuenta acordada para saneamiento de presupuestos aprobados, legajo y roles). | **Casilla real** con contraseña fuerte y 2FA (separada de los correos personales de Román y Luana). |
| `facturacion@estudiovune.com` *(o `administracion@estudiovune.com`)* | Recepción y envío de facturas, comprobantes de pago y documentación contable vinculada al Legajo documental. | **Casilla real** (útil para centralizar el circuito administrativo). |
| `hola@estudiovune.com` *(si ya existe)* | `Reply-To` comercial por defecto en presupuestos o comunicaciones con clientes externos. | Verificar si ya existe en cPanel. |

---

## 3. Registros DNS de Resend para autenticar `estudiovune.com` (cPanel Zone Editor)

- **Región Resend:** `sa-east-1` (São Paulo)
- **Capacidades:** `sending: enabled`, `receiving: disabled` (no toca el MX raíz `mail.estudiovune.com`).

| Tipo | Nombre / Host | Valor | Prioridad | TTL |
| --- | --- | --- | --- | --- |
| `TXT` | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC/kmWMXS9cW5VDBAIaqSVHtSLPccxULNCNEA5GWj/aKsi5758XuIDhuS7dADUKTNnbUWBu8JiuGhb+7z6/SYJ4TFH6+g2H29cicgSK2A79HXE2jUN1x9VJwb6TpINmVTNK+ysSAspvK3LnHgVOpqsvDSyApgriHC8icRdkJ6U0tQIDAQAB` | — | Auto |
| `MX` | `send` | `feedback-smtp.sa-east-1.amazonses.com` | `10` | Auto |
| `TXT` | `send` | `v=spf1 include:amazonses.com ~all` | — | Auto |
| `CNAME` | `rsend` | `send.forge.rmta.net` | — | Auto |

*(Recomendación extra una vez verificado: agregar registro DMARC `TXT` en `_dmarc` con valor `v=DMARC1; p=none;` para evitar caída en spam en Gmail/Outlook).*
