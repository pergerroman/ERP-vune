-- 011_grant_table_and_sequence_privileges.sql
-- Otorga permisos explícitos de esquema, tablas, secuencias y funciones
-- a los roles authenticated y service_role (respetando RLS y principio de mínimo privilegio).

grant usage on schema public to authenticated, service_role;

-- Revocar cualquier permiso residual de tabla/secuencia a anon (ERP es 100% privado)
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Permisos DML sobre tablas operativas (gobernadas por RLS) para usuarios autenticados
grant select, insert, update, delete on table
  public.profiles,
  public.clients,
  public.prospects,
  public.quotes,
  public.project_templates,
  public.projects,
  public.project_stages,
  public.tasks,
  public.time_entries,
  public.documents,
  public.user_kpis,
  public.notifications
to authenticated;

-- Tablas de seguridad estricta:
-- audit_logs es inmutable (solo lectura para equipo interno; escritura exclusiva por triggers SECURITY DEFINER)
revoke insert, update, delete, truncate on table public.audit_logs from authenticated;
grant select on table public.audit_logs to authenticated;

-- user_emails: lectura y borrado de secundarios propios (alta y verificación solo vía Edge Function con service_role)
revoke insert, update, truncate on table public.user_emails from authenticated;
grant select, delete on table public.user_emails to authenticated;

-- Permisos sobre secuencias de códigos trazables y presupuestos
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Acceso completo para service_role (Edge Functions, administración y cron)
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Defaults para futuras migraciones ejecutadas como postgres
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges for role postgres in schema public
  grant all privileges on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to authenticated, service_role;
