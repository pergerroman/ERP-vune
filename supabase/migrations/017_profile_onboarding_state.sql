-- 017_profile_onboarding_state.sql
-- Persiste cuándo cada usuario completó u omitió la guía de primeros pasos.
-- NULL = todavía no finalizada/omitida (se muestra automáticamente en Inicio).

alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz;

comment on column public.profiles.onboarding_completed_at is
  'Fecha y hora en que el usuario finalizó o saltó la guía de primeros pasos. NULL indica que todavía debe mostrarse al iniciar.';
