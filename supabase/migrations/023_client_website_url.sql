-- 023_client_website_url.sql
-- Agrega enlace web opcional por cliente (visible en formulario y ficha del cliente).

alter table public.clients
  add column if not exists website_url text
  check (website_url is null or website_url ~* '^https?://');
