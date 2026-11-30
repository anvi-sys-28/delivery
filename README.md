# Food Logistics — Super Admin

Operations and monitoring console for the Food Logistics platform. Standalone React + Vite application; talks only to the backend API.

## Setup

```bash
cp .env.example .env
pnpm install
pnpm dev        # http://127.0.0.1:5173
```

`.env`:

```
VITE_API_URL=http://localhost:4000
VITE_GOOGLE_MAPS_API_KEY=        # optional; without it the live map shows a schematic fallback
```

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Vite dev server |
| `pnpm build` | Typecheck + production build to `dist/` |
| `pnpm preview` | Serve the build |
| `pnpm typecheck` | `tsc -b` |

## Deploy (Vercel)

This repository is self-contained. On Vercel set:

- Framework: Vite
- Install: `pnpm install --frozen-lockfile` (from `vercel.json`)
- Build: `pnpm build`
- Output: `dist`
- Env: `VITE_API_URL=https://api.yourdomain.com`

`vercel.json` already adds the SPA rewrite required by the client router. Any static host works: deploy `dist` and route all paths to `index.html`.

## Accounts

Use the staff accounts created by the backend seed (`admin@foodlogistics.local` / `Admin@12345`), then create real staff accounts and change the password.

## Structure

```
src/
  components/   UI primitives, layout, charts, DataTable, LiveMap
  features/     One folder per admin domain (orders, bookings, tracking, ...)
  lib/          API client, socket, stores, formatters, downloads
  router.tsx    Routes + permission guards
vendor/         Shared contracts and typed API client (copied from the backend repo)
```

`vendor/` is part of this repository so the app installs and builds independently. If the API contract changes, update the vendored copies in the backend, super-admin, customer-app and partner-app repositories together.
