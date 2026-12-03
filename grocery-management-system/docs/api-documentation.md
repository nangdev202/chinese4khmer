# API documentation

Base path: `/api`. All bodies are JSON.

## Conventions

- Success: `{ "data": ... }`. Lists add `"meta": { "page", "pageSize", "total", "totalPages" }`.
- Pagination query: `page` (default 1), `pageSize` (default 20, max 100).
- Errors: `{ "error": { "code", "message", "details?" } }`.
- Every response carries an `X-Request-Id` header (an incoming one is reused) that matches the server log line.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Body, query, or params failed validation; `details` lists `{ path, message }` |
| 400 | `INVALID_JSON` | Request body is not valid JSON |
| 404 | `NOT_FOUND` | Unknown route or record |
| 409 | `DUPLICATE` | A unique field (e.g. name, SKU) already exists |
| 409 | `IN_USE` / feature-specific | Record is referenced elsewhere |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 1 MB |
| 503 | `DATABASE_UNAVAILABLE` | PostgreSQL cannot be reached |
| 500 | `INTERNAL_SERVER_ERROR` | Unexpected; details are logged server-side only |

## Health

- `GET /api/health` → `200` `{ data: { status: "ok", timestamp } }`. Liveness only; does not touch the database.
- `GET /api/health/ready` → `200` when the database responds, `503` otherwise: `{ data: { status: "ready" | "unavailable", database: "up" | "down", timestamp } }`.

## Categories

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/categories` | Query: `search`, `status` (`active` \| `inactive` \| `all`), pagination. Sorted by name |
| `GET` | `/api/categories/:id` | |
| `POST` | `/api/categories` | Body: `name` (required, ≤80), `description?`, `isActive?` → `201` |
| `PATCH` | `/api/categories/:id` | Any subset of the create fields |
| `DELETE` | `/api/categories/:id` | `204`; `409 CATEGORY_IN_USE` if it still has products (deactivate it instead) |

Category shape: `{ id, name, description, isActive, productCount, createdAt, updatedAt }`.

Authentication is not enforced yet. Once added, routes will require a session and the matching permission (e.g. `categories:write`).
