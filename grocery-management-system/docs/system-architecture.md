# System architecture

The application is an npm-workspaces monorepo with three packages:

- `client` is a React SPA served by Vite during development.
- `server` is an Express JSON API. It owns validation, request handling, and Prisma access.
- `shared` contains API contracts and constants imported by both applications.

The client sends API requests to `/api`; Vite proxies these requests to the local API at port 4000. In production, deploy the client and API behind the same origin or configure the API's allowed client origin. PostgreSQL is the source of truth for business data.

Server request flow: helmet → CORS → JSON body (1 MB) → request logger → feature router (validate → asyncHandler → service → Prisma) → 404 → error middleware, which turns HttpError, zod, body-parser, and Prisma errors into the standard error shape.

Feature areas are built incrementally; Categories is the reference module. Authentication and permissions are not active yet.
