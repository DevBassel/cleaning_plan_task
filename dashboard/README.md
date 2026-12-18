# Dashboard

## Prerequisites

- Node.js 20+
- pnpm
- Running API (default `http://localhost:4000/api/v1`)

## Install

```bash
cd dashboard
pnpm install
```

## Configure

```bash
cp .env.example .env
```

Set `VITE_API_URL` in `.env`:

```env
VITE_API_URL=http://localhost:4000/api/v1
```

## Run

Development server:

```bash
pnpm dev
```

Dashboard runs at `http://localhost:5173`.

Production build and preview:

```bash
pnpm build
pnpm preview
```
