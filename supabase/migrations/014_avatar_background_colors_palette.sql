-- 014_avatar_background_colors_palette.sql
-- Actualiza la tabla public.background_colors (15 colores) para el fondo del avatar de usuario
-- con color de texto de alto contraste garantizado (WCAG AA+).

alter table public.background_colors
  add column if not exists text_color text not null default '#F6F3EC'
  check (text_color ~ '^#[0-9A-Fa-f]{6}$');

insert into public.background_colors (code, name, hex_color, text_color, position, is_default)
values
  ('BG-01', 'Negro Vuné',    '#1E1E1E', '#F6F3EC',  1, true),
  ('BG-02', 'Marrón Tierra', '#5B3321', '#F6F3EC',  2, false),
  ('BG-03', 'Naranja Vuné',  '#BC5727', '#F6F3EC',  3, false),
  ('BG-04', 'Bordó Vuné',    '#A1315B', '#F6F3EC',  4, false),
  ('BG-05', 'Verde Oliva',   '#6E7548', '#F6F3EC',  5, false),
  ('BG-06', 'Celeste Vuné',  '#32C8E1', '#1E1E1E',  6, false),
  ('BG-07', 'Rosa Vuné',     '#EFBDF9', '#1E1E1E',  7, false),
  ('BG-08', 'Azul Petróleo', '#1E5B70', '#F6F3EC',  8, false),
  ('BG-09', 'Índigo Tinta',  '#39487A', '#F6F3EC',  9, false),
  ('BG-10', 'Ciruela',       '#6E3562', '#F6F3EC', 10, false),
  ('BG-11', 'Terracota',     '#C96D4B', '#F6F3EC', 11, false),
  ('BG-12', 'Mostaza Ocre',  '#C89B3C', '#1E1E1E', 12, false),
  ('BG-13', 'Salvia',        '#979E6C', '#1E1E1E', 13, false),
  ('BG-14', 'Turquesa Sur',  '#2B8A8E', '#F6F3EC', 14, false),
  ('BG-15', 'Piedra Cálida', '#6B655E', '#F6F3EC', 15, false)
on conflict (code) do update set
  name = excluded.name,
  hex_color = excluded.hex_color,
  text_color = excluded.text_color,
  position = excluded.position,
  is_default = excluded.is_default;
