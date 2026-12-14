-- 012_profile_customization_bg_and_avatar.sql
-- Tabla de 15 colores de fondo para personalizar el ERP por usuario + soporte de foto de perfil (avatar_url + bucket user-avatars).

create table if not exists public.background_colors (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  hex_color text not null check (hex_color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer not null unique,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists uq_background_colors_single_default
  on public.background_colors (is_default)
  where is_default = true;

insert into public.background_colors (code, name, hex_color, position, is_default)
values
  ('BG-01', 'Crema Vuné',       '#F6F3EC',  1, true),
  ('BG-02', 'Blanco Cálido',    '#F7F7F4',  2, false),
  ('BG-03', 'Papel Algodón',    '#FBF9F5',  3, false),
  ('BG-04', 'Arena Suave',      '#EFE7DA',  4, false),
  ('BG-05', 'Lino Natural',     '#ECE7DE',  5, false),
  ('BG-06', 'Terracota Pálida', '#F5E8E1',  6, false),
  ('BG-07', 'Durazno Tiza',     '#F7ECE4',  7, false),
  ('BG-08', 'Ocre Claro',       '#F4EFE0',  8, false),
  ('BG-09', 'Salvia Suave',     '#EEF1E6',  9, false),
  ('BG-10', 'Menta Mineral',    '#E8F2EE', 10, false),
  ('BG-11', 'Celeste Bruma',    '#E7F4F7', 11, false),
  ('BG-12', 'Glaciar Claro',    '#EDF2F7', 12, false),
  ('BG-13', 'Lavanda Papel',    '#F1EDF6', 13, false),
  ('BG-14', 'Rosa Arcilla',     '#F6EBF0', 14, false),
  ('BG-15', 'Piedra Clara',     '#ECECEA', 15, false)
on conflict (code) do update set
  name = excluded.name,
  hex_color = excluded.hex_color,
  position = excluded.position,
  is_default = excluded.is_default;

alter table public.background_colors enable row level security;

revoke all on table public.background_colors from anon;
grant select on table public.background_colors to authenticated;
grant all privileges on table public.background_colors to service_role;

drop policy if exists "Internal team can view background colors" on public.background_colors;
create policy "Internal team can view background colors" on public.background_colors
  for select to authenticated
  using (public.is_internal_team());

drop policy if exists "Admin can manage background colors" on public.background_colors;
create policy "Admin can manage background colors" on public.background_colors
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Columnas de personalización en public.profiles
alter table public.profiles
  add column if not exists background_color_id uuid references public.background_colors(id) on delete set null,
  add column if not exists avatar_url text;

create index if not exists idx_profiles_background_color_id on public.profiles(background_color_id);

-- Asignar Crema Vuné por defecto a los perfiles existentes sin color
update public.profiles
set background_color_id = (select id from public.background_colors where is_default = true limit 1)
where background_color_id is null;

-- Bucket público de Avatares de perfil (solo imágenes JPG/PNG/WebP hasta 2 MB; escritura restringida a la carpeta propia)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-avatars',
  'user-avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view user avatars" on storage.objects;
create policy "Public can view user avatars"
  on storage.objects for select
  using (bucket_id = 'user-avatars');

drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'user-avatars'
    and public.is_internal_team()
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin())
  );

drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Users can update own avatar"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'user-avatars'
    and public.is_internal_team()
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin())
  )
  with check (
    bucket_id = 'user-avatars'
    and public.is_internal_team()
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin())
  );

drop policy if exists "Users can delete own avatar" on storage.objects;
create policy "Users can delete own avatar"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'user-avatars'
    and public.is_internal_team()
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin())
  );
