# API

## Prerequisites

- Node.js 20+
- pnpm
- A Supabase project with `database/migrations/*.sql` applied in numeric order

## Install

```bash
cd api
pnpm install
```

## Configure

```bash
cp .env.example .env
```

Set these values in `.env`:

| Variable | Description |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Supabase server-side secret key |
| `CORS_ORIGIN` | Allowed frontend origin, e.g. `http://localhost:5173` |

## Run

Development server with auto-reload:

```bash
pnpm dev
```

API runs at `http://localhost:4000` (`/api/v1/health` for health check).

Production build and start:

```bash
pnpm build
pnpm start
```
