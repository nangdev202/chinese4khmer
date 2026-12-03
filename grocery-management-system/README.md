# Grocery Management System

A TypeScript monorepo starter for a grocery store management application.

## Stack

- **Client:** React, TypeScript, Vite, React Router
- **Server:** Node.js, Express, TypeScript, Prisma
- **Database:** PostgreSQL
- **Shared:** reusable TypeScript contracts and constants

## Getting started

Requirements: Node.js 20.19+ (or 22.12+) and Docker with Compose.

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start PostgreSQL:

   ```sh
   npm run db:up        # docker compose up -d db
   ```

3. Configure the environment:

   ```sh
   cp .env.example .env
   ```

4. Generate the Prisma client and create the database schema:

   ```sh
   npm run db:generate
   npm run db:migrate   # prompts for a migration name the first time, e.g. "init"
   npm run db:seed      # Admin/Manager/Cashier roles, units, starter categories
   ```

5. Start the API and web client:

   ```sh
   npm run dev
   ```

The web app is available at <http://localhost:5173>. API checks: <http://localhost:4000/api/health> (process up) and <http://localhost:4000/api/health/ready> (database reachable).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Watch-builds `shared`, runs the API (tsx watch) and the web app (Vite) |
| `npm test` | Runs the API test suite (no database needed; data access is mocked) |
| `npm run typecheck` | Type-checks all three packages |
| `npm run build` / `npm start` | Production build, then serve the API from `server/dist` |
| `npm run db:studio` | Opens Prisma Studio to browse data |
| `npm run db:reset` | Drops, re-migrates, and re-seeds the database |

## Workspace layout

- `client/` — React application, feature areas, and reusable UI.
- `server/` — Express API, feature modules, Prisma schema, and tests.
- `shared/` — shared contracts and constants consumed by both apps.
- `docs/` — architecture, database, and API notes.

### Adding a feature

**Categories** is the reference module; copy its shape for each new feature.

```
server/src/modules/<feature>/
  <feature>.schema.ts    zod schemas for body, query, and params
  <feature>.service.ts   Prisma queries and business rules; throws HttpError
  <feature>.routes.ts    validate(...) + asyncHandler(...), mounted in routes/index.ts
  <feature>.test.ts      supertest against app, with the service mocked

client/src/features/<feature>/
  <feature>.api.ts       typed calls through lib/api-client.ts
  <Feature>Page.tsx      the page, registered in routes/AppRoutes.tsx
```

Put request/response types used by both apps in `shared/src/types`. Register each page in `client/src/routes/navigation.ts`, which drives the sidebar, page titles, and placeholder routes.

Status: Categories is complete end to end. The dashboard uses demo data. Authentication and permissions are not wired up yet; permission keys and default roles are defined in `shared/src/constants`.
