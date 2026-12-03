# System architecture

An npm-workspaces monorepo with three packages:

- `client`: React SPA (Vite, React Router, TanStack Query).
- `server`: Express JSON API. It owns authentication, validation, business rules and Prisma access.
- `shared`: DTO types, permission keys, default roles and constants imported by both apps. It builds to `shared/dist`, and `npm run dev` watch-builds it.

MySQL 8 / MariaDB 10.4+ is the source of truth for all business data (see [database-design.md](database-design.md)).

## Deployment shape

- **Development:** Vite serves the client on 5173 and proxies `/api` to the API on 4000 (configurable with `WEB_PORT` and `API_PROXY_TARGET`).
- **Production:** the API also serves `client/dist`, falling back to `index.html` for client routes, so everything runs on one origin and one port. The Dockerfile builds this as a single image that runs `prisma migrate deploy` on start. `docker-compose.yml` provides MySQL 8.4.

## Server

Request flow: helmet → CORS → cookie parser → JSON body (1 MB) → request logger → router → 404 → error middleware. JSON responses convert `BigInt` IDs to strings and `Decimal` to numbers.

- **Startup** checks the database: whether it is reachable, whether the tables exist, and whether there are users. It prints what to run if not.
- **Online shop** (`modules/shop`, `modules/online-orders`): `/api/shop` is public with its own shopper sign-in (`gms_shop` cookie, `customer_accounts` / `customer_sessions`). Orders are priced by the same `quoteSale` as the till and claim stock without moving it; placing an order locks the product rows so two shoppers can't buy the last item. Staff complete an order through `createSale` with the quoted prices (`priceOverrides`), so the sale, stock, cash and statements are the same as any till sale.
- **Sessions:** `/api/health`, `/api/auth` and `/api/shop` are public. Everything else is behind `requireAuthentication`. It looks up the cookie token's hash in `user_sessions` and loads the user with all roles and permissions. Revoking a session, deactivating a user or changing their roles takes effect on the next request.
- **Modules** (`src/modules/<feature>/`) are split into layers:
  - `<feature>.schema.ts`: zod schemas for bodies and queries, plus the input types inferred from them.
  - `<feature>.mapper.ts`: the Prisma `include` shapes and the functions that turn rows into the DTOs in `shared`.
  - `<feature>.service.ts`: the business rules. Functions take parsed input and an `Actor` (`{ userId, ip }`, from `lib/http.ts`), run their own transactions and return DTOs. They know nothing about Express, so seeds, jobs, tests and other modules call them directly (for example, customers collect debt through `sales.service`'s `applySalePayment`).
  - `<feature>.routes.ts`: thin handlers, one line each. They check permissions, validate, call the service and choose the status code.
  - Large modules split the service further (`sales/sync.service.ts` for offline sync, `products/products.import.ts` for spreadsheet import). Modules import each other's services and mappers, never their routes.
- **Routes** declare `requirePermission(...)` and `validate({ body, query, params })` with zod. IDs are parsed to `BigInt`.
- **Store context** (`lib/db.ts → storeContext`): the single store, its default warehouse, time zone and settings, cached for 30 s. Day boundaries for reports and document numbers use the store time zone (`lib/time.ts`).
- **Pricing** (`lib/pricing.ts`, unit-tested): KHR, line discounts, the order discount split by value, per-line tax, and the total rounded down to the cash step. The POS mirrors it for display; the server's result is what gets recorded.
- **Stock engine** (`lib/stock.ts`): every stock change locks the `inventory_stocks` row (`SELECT … FOR UPDATE`).
  - Incoming stock creates or refills a batch and updates the weighted average cost.
  - Outgoing stock takes batches first-expiry-first-out. Sales skip expired batches. Oversells allowed for offline sync or `allowNegativeStock` draw on expired batches before going negative.
  - Every allocation writes an `inventory_movements` row with `balance_after_base`, and sales record which batches they used (`sale_item_batches`) so returns go back to the same batches.
- **Money:** payments resolve to a cash account from the payment method's account type and the currency. Every movement of money writes `cash_transactions` (amount, currency and KHR value).
- **Transactions:** sales, returns, voids, receipts, payments, adjustments and expenses each run in one `READ COMMITTED` transaction, together with their stock and cash entries and document number (`document_sequences`).
- **Till shifts** (`modules/shifts`): `recordCash` tags every cash entry with the acting user's open shift, so a shift's expected drawer cash is always the float plus its tagged cash-drawer movements.
- **Background jobs** (`jobs/scheduler.ts`): they start once the database is ready and are safe to run on several instances. Hourly, they mark past-expiry batches `EXPIRED`. Every 6 hours, they delete staff and shopper sessions that ended more than 30 days ago.
- **Idempotency:** sales carry a `clientTransactionId`. Offline sales sync through `devices` and `sync_operations`, so retries never double-record.
- The error middleware turns `HttpError`, zod, body-parser and Prisma errors (unique index, not found, foreign key, connection) into `{ error: { code, message, details? } }`. Sign-in is rate limited, and sensitive actions are written to `audit_logs`.

## Client

- `AuthProvider` loads `/auth/me`, exposes `can(...permissions)`, and returns to the sign-in page on any 401. `SettingsProvider` supplies store settings, including the current USD rate.
- `routes/navigation.ts` lists every page with the permissions it needs and its sidebar section (My work, Store, Money, Admin). It drives the sidebar, the route guards and the landing page.
- **Role-based home:** users with reports and dashboard access land on the store **Dashboard**; everyone else (cashiers) lands on **My day** (`/my-day`, from `/dashboard/me`): their own sales, cash and credit today, their till shift, shortcuts and recent receipts. **My profile** (`/account`, from the sidebar profile card) edits name, email and phone, changes the password and lists signed-in devices.
- **Online shop** (`features/shop`, lazy-loaded at `/shop`): its own layout and `ShopAuthProvider`, a cart in `localStorage` priced by `/shop/cart/quote`, checkout, order tracking with a timeline, and an account page with receipts, statement and profile. Requests to `/shop/...` never trigger the staff sign-out.
- **Online orders** (`features/online-orders`): a stage board (new, preparing, ready, out for delivery) with a sidebar badge polled every 45 s, and an order dialog to confirm, mark ready or dispatched, cancel with a reason, or complete with a payment or on account. The customer dialog has an **Online access** tab to give, reset or switch off a customer's shop sign-in.
- **Settings → Overview** shows who is online (with sign-out), open shifts, online orders, till sync and database health. **Settings → Online shop** opens the shop and sets pickup, delivery, pay on account, minimum order, stock display and a notice.
- Each folder in `features/` is one page. Data goes through `lib/api.ts` (typed endpoints) and TanStack Query; mutations invalidate the affected queries. `lib/format.ts` formats riel (`12,500 ៛`) and dollars.
- **POS** (`features/pos`):
  - The full catalog loads once from `/products/catalog`, so barcode lookups are local.
  - The cart is saved in `localStorage`, and so is a queue of sales made while the API is unreachable.
  - The queue syncs to `/sync/sales` when the browser comes back online, every minute, or on demand.
  - A banner shows the cashier's till shift, with pay in, pay out and close. With **Require an open shift** on, checkout asks for a shift first.
- **Shifts** (`features/shifts`): the cashier's own open shift, plus history with over/short for finance users. `ShiftDialogs` (open, pay in/out, count and close, detail) is shared with the POS.
- **Statements**: `components/shared/StatementView` renders customer and supplier statements (date range, CSV, print). It appears in the customer detail modal and the supplier statement modal.
- **Reports** have tabs for Sales, Profit & loss, End of day (the Z report, which needs finance access), Purchases, Inventory and Customer debt.
- **Products** has price history per product, bulk percentage price changes (preview, then apply) and CSV import (template, check, then import).
- **Inventory → Batches** can correct a batch number or expiry date, and quarantine or release a batch.
- **Settings → Tills & sync** lists POS devices (rename, disable) and the offline-sync log. **Signed-in devices** in the sidebar lists your sessions. **Settings → Users** shows each user's sessions and can sign them out everywhere.

## Tests

- `npm test`: API unit tests (pricing rules, auth and error handling) with supertest. No database is needed.
- `npm run test:integration`: real flows against the MySQL database in `TEST_DATABASE_URL`. It wipes the database and runs the base seed, then tests:
  - SKUs and barcodes, and the opening stock ledger.
  - A KHR/USD sale with change, and idempotent retries.
  - The overselling guard, returns into batches, and voids.
  - A USD purchase received into a dated batch at landed cost.
  - An offline sync that oversells, and permissions.
  - `online-shop.test.ts`: the shop closed/open switch, guest browsing and quotes, shopper sign-up kept apart from staff sessions, stock reservation and idempotent ordering, the staff flow from confirmation to a real sale, customer cancellation, staff-managed online access, the profile, "my day" and the admin overview.
  - `operations.test.ts`: till shifts (float, pay-out, close with a shortage), `requireOpenShift`, customer and supplier statements against live balances, P&L against the sales report, purchases and daily reports, sessions, devices, batch quarantine, product import and bulk price changes.
