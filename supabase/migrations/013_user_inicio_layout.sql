-- 013_user_inicio_layout.sql
-- Persiste la configuración personalizada de la pizarra/canvas de Inicio por cada usuario.
-- NULL significa que el usuario usa la visualización inicial por defecto.

alter table public.profiles
  add column if not exists inicio_layout_json jsonb;

comment on column public.profiles.inicio_layout_json is
  'Diseño personalizado de bloques (orden, ancho en grilla de 12 columnas y visibilidad) para la pantalla de Inicio del usuario. NULL = vista por defecto.';
