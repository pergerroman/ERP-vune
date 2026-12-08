# ERP interno Estudio Vuné

Primera versión del ERP interno de Estudio Vuné, construida con Vite, Tailwind CSS y JavaScript vanilla con ES Modules.

## Requisitos

- Node.js 20 o superior
- npm

## Desarrollo

```bash
npm install
```

Para conectar una instancia local a Supabase, copiá `.env.example` como `.env.local` y completá las variables publicables del proyecto. No uses una clave `service_role` en el frontend.

```bash
npm run dev
```

Vite muestra en la terminal la dirección local (por defecto `http://localhost:5173`).

## Producción

```bash
npm run build
npm run preview
```

## Estructura

- `src/`: frontend modular en JavaScript vanilla.
  - `components/` y `pages/`: componentes compartidos y pantallas.
  - `lib/` y `services/`: utilidades base e integración con servicios.
  - `styles/vune-tokens.css`: tokens visuales de la aplicación, importados desde `src/main.js`.
  - `utils/` y `data/`: lógica reutilizable y datos de la aplicación.
- `supabase/migrations/`: migraciones del backend, gestionadas vía MCP de Supabase y documentadas en [`docs/backend-supabase.md`](docs/backend-supabase.md).
- `design/stitch/`: referencias HTML de Stitch: `inicio.html`, `proyectos.html` y `clientes.html`.
- `assets/`: recursos servidos por la aplicación, incluido el logotipo local.
- `docs/`: documentación del proyecto: [`contexto.md`](docs/contexto.md), [`backend-supabase.md`](docs/backend-supabase.md) y [`vune-identity/`](docs/vune-identity/).
- `index.html`, `vite.config.js` y `package*.json`: entrada y configuración de Vite; se mantienen en la raíz.
- `.env.example`: plantilla de configuración local. Para conectar Supabase, copiá este archivo como `.env.local` y completá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. `.env.local` no se versiona.

Lee [`docs/contexto.md`](docs/contexto.md) para el contexto de producto y [`docs/vune-identity/SKILL.md`](docs/vune-identity/SKILL.md) para los criterios de identidad. La única fuente de verdad de tokens de la aplicación es `src/styles/vune-tokens.css`.

## Alcance de esta versión

El modo demo conserva datos de prueba para trabajar sin credenciales. Con Supabase configurado, Auth y los servicios de datos usan la sesión y las tablas definidas en el contrato de backend.
