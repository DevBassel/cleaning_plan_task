# Cleaning Plan Management Dashboard

React 19 + TypeScript + Vite 6 + React Router 7 dashboard, styled with Tailwind CSS v4 and shadcn/ui (`new-york`) following the Store Dashboard reference.

## Commands

```bash
pnpm install
pnpm dev         # Vite dev server on http://localhost:5173
pnpm typecheck   # tsc --noEmit
pnpm lint        # eslint .
pnpm build       # production build to dist/
pnpm preview     # preview production build on port 5173
```

## Environment

Copy `.env.example` to `.env` and set:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:4000/api/v1` | Base URL for the Fastify API |

The API `CORS_ORIGIN` must include the dashboard origin (default `http://localhost:5173`). Never place Supabase secret keys in this app.

## Authentication

- `src/api/client.ts` — axios instance (`apiClient`), bearer token request interceptor, 401 session-clear handler, `tokenStorage`, `toApiError`.
- `src/api/auth.api.ts` — `login`, `register`, `forgotPassword`, `me` endpoints.
- `src/providers/auth-provider.tsx` — `AuthProvider` + `useAuth`: restores and validates the session via `GET auth/me`, exposes `login` / `logout`.
- `src/components/auth/protected-route.tsx` — `ProtectedRoute` (redirects to `/login` preserving target) and `GuestRoute`.
- `src/pages/login/index.tsx` — sign-in form with inline validation and API error display.
- Token keys in localStorage: `cleaning-dashboard-access-token` and cached `cleaning-dashboard-user`.
- Logout clears local storage only; the API is stateless and has no logout/refresh endpoint.

## Structure

- `src/components/ui` — shadcn/ui primitives (vendored).
- `src/components/layout` — `DashboardLayout`, `DashboardSidebar`, `DashboardHeader`, `Breadcrumbs`, `NotificationMenu`, `ThemeToggle`, `UserMenu`.
- `src/components/shared` — `PageContainer`, `PageHeader`, `EmptyState`, `LoadingState`.
- `src/components/theme` — light/dark/system theme provider (`cleaning-dashboard-theme` localStorage key).
- `src/components/feedback` — Sonner `Toaster`.
- `src/config/navigation.ts` — sidebar items, route titles, and descriptions.
- `src/pages/*` — route pages (`/login` is public; dashboard routes require auth).

## Routes

Public: `/login`. Protected inside dashboard layout: `/`, `/cleaning-plans`, `/rooms`, `/staff`, `/scans`, `/audit-logs`, `/settings`, plus `*` not-found.

## Notes

Module pages are still shells: no cleaning plan, room, staff, scan, audit, or settings CRUD yet.
