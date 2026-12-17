-- 021_client_drive_folder_url.sql
-- Agrega link opcional a carpeta de Google Drive por cliente (visible en la ficha del cliente).

alter table public.clients
  add column if not exists drive_folder_url text
  check (drive_folder_url is null or drive_folder_url ~* '^https?://');
