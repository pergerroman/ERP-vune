---
trigger: always_on
description: Regla raíz de activación permanente para ERP-vune que remite a AGENTS.md sin duplicar instrucciones ni exponer secretos.
---

# Núcleo operativo ERP-vune

- Seguí en todo momento las reglas de alcance, identidad Vuné, negocio, seguridad, edición y verificación definidas en `AGENTS.md` (fuente única de verdad en la raíz del repositorio) y en `.agents/rules/ponytail.md`.
- No dupliques en reglas auxiliares el detalle de `AGENTS.md` ni uses includes inline para mantener acotado el presupuesto de contexto.
- Antes de activar subagentes o coordinar con Codex (`codex-bridge`) o Stitch, consultá `docs/agent-workflow.md`.
- Prohibido leer, copiar o exponer `docs/credenciales-correos.local.md`, `.env`, `.env.local`, claves `service_role`, tokens de cPanel o `CRON_SHARED_SECRET`.
- No modifiques los 3 pendientes técnicos vigentes (`sistema.estudiovune.com`, alta del usuario `admin` y `CRON_SHARED_SECRET`) ni ejecutes commits, pushes, deploys o migraciones destructivas sin autorización explícita.
