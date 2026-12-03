# Grocery Management System

A full-stack management app for a single grocery store in Cambodia. Prices are in riel (KHR) and dollars (USD) are taken at the till. It covers retail, wholesale and credit sales, multi-unit products (can / pack / carton), barcodes, expiry batches sold first-expiry-first-out, damaged and expired stock, cash accounts, and a POS that keeps selling offline.

## Features

| Area | What you can do |
| --- | --- |
| **Dashboard** | Today's sales and profit vs yesterday, month vs last month, 14-day trend, best sellers, low stock, expiring batches, customer debt and supplier payables |
| **Point of sale** | Scan any unit's barcode (bottle, pack, carton), retail or wholesale prices, line and order discounts, KHR cash rounding, split payments in KHR and USD with change in riel, sell on credit to a customer, receipt printing. The catalog is loaded once, so scanning is instant. If the API is unreachable, sales queue on the till and sync automatically |
| **Sales** | Filter receipts, payments and returns history, take payment on a balance, partial returns (sellable items go back into their original batches; damaged/expired are written off), void with a reason, CSV export |
| **Products** | SKU, category, brand, tax, reorder level, expiry tracking; any number of units with conversion, barcodes and retail/wholesale prices in KHR or USD; opening stock; price history, bulk price changes by %, spreadsheet import with dry run |
| **Inventory** | Stock levels and value, batches by expiry (expiring soon / expired / write off all expired), full movement ledger with running balance, stock counts and adjustments (found, lost, damaged, expired) |
| **Purchases** | Orders in KHR or USD at a set exchange rate, partial deliveries into dated batches at landed cost, supplier payments, returns to supplier from the exact batch |
| **Customers / Suppliers** | Codes, retail/wholesale price list, credit limits, opening balances, live balances, debt collection (oldest sales first) |
| **Till shifts** | Open a shift with a riel/dollar float, pay-ins and pay-outs, live expected cash, count at close with over/short posted automatically; optionally require a shift before selling |
| **Expenses / Finance** | Expenses by category paid from a cash account, void with reversal; cash drawer, bank and KHQR accounts per currency, transfers, cash in/out, daily cash flow |
| **Reports** | Net sales, profit and margin by day, product, category, payment method and cashier; profit & loss (stock losses and expenses); purchases by supplier and product; end-of-day report; inventory valuation and expiry; customer debt; customer and supplier statements |
| **Online shop** | A public storefront at `/shop`: customers sign up with their phone, browse live prices (wholesale customers see wholesale) and stock, and order for pickup or delivery, paying cash, by transfer or on account. They track orders and see receipts, balance and statement. Staff work orders on **Online orders** (new → preparing → ready / out for delivery → completed into a real sale) and can give existing customers online access |
| **My day / My profile** | Cashiers land on their own day (their sales, cash taken, credit given, till shift, shortcuts); admins and managers land on the store dashboard. Everyone has a profile page for their details, password and signed-in devices |
| **Settings** | Overview of who's online (sign anyone out), open shifts, online orders and system health; online shop switch and options; store details, time zone, cash rounding, USD rate history, payment methods, cash accounts, units, users with several roles, roles and permissions, signed-in sessions, POS devices and sync log, audit log |

Signing in is required, with a username or email. Users can have several roles; each page and API route checks permissions such as `sales.void`. The built-in roles are **Admin** (everything), **Manager** (everything except users and settings, including online orders), and **Cashier** (POS, sales, customers and debt collection). Give a role `online_orders.manage` to let it handle online orders. Shoppers have separate accounts and never get into the back office.

## Stack

- **Client:** React 19, TypeScript, Vite, React Router, TanStack Query
- **Server:** Node.js, Express, TypeScript, Prisma, Zod; database-backed sessions in an httpOnly cookie
- **Database:** MySQL 8 or MariaDB 10.4+ (`utf8mb4_unicode_ci`)
- **Shared:** TypeScript types and constants used by both apps

## Getting started

Requirements: Node.js 20.19+ (or 22.12+) and MySQL 8 / MariaDB 10.4+. XAMPP works, or Docker Compose can run MySQL for you.

```sh
npm install
cp .env.example .env     # point DATABASE_URL at an EMPTY database
npm run db:up            # optional: start MySQL 8.4 in Docker
npm run db:deploy        # create all tables
npm run db:seed:demo     # base data + a month of sample store activity
npm run dev
```

With XAMPP, create the database first (phpMyAdmin or `CREATE DATABASE grocery_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`) and use `DATABASE_URL=mysql://root:@localhost:3306/grocery_app`. Prisma manages the tables, so don't import `docs/database/grocery_management.sql` into the same database. That file is a reference copy of the schema.

Open <http://localhost:5173> and sign in (the customer shop is at <http://localhost:5173/shop>; switch it on in **Settings → Online shop**):

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `ChangeMe123!` | Admin |
| `manager` | `Password123!` | Manager (demo seed only) |
| `sokha`, `dara` | `Password123!` | Cashier (demo seed only) |

For a clean store with no sample data, run `npm run db:seed` instead. It creates currencies (KHR, USD at 4,100 ៛), the store and warehouse, units, payment methods, cash accounts, expense categories, permissions, roles, and the admin account from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`. It only creates the admin when no users exist yet. **Change the admin password after you first sign in** (sidebar → key icon).

## Configuration

All settings live in `.env` (see `.env.example`).

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `mysql://user:password@host:3306/database` |
| `SESSION_HOURS` | How long a sign-in lasts (default 12) |
| `PORT` | API port (default 4000) |
| `CLIENT_ORIGIN` | Allowed CORS origin in development |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin created by the seed |
| `LOG_LEVEL` | `debug`, `info`, `warn` or `error` |
| `API_PROXY_TARGET`, `WEB_PORT` | Dev only: where Vite proxies `/api` (default `http://localhost:4000`) and its port (default 5173) |

Sessions are random tokens stored hashed in `user_sessions`, so no signing secret is needed. Signing out, changing a password, or deactivating a user revokes the sessions immediately.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Watch-builds `shared`, runs the API (tsx watch) and the web app (Vite) |
| `npm test` | API unit tests (no database needed) |
| `npm run test:integration` | End-to-end store flows against a real database. Set `TEST_DATABASE_URL` to a **throwaway** database (it is wiped) with migrations applied |
| `npm run typecheck` | Type-checks all three packages |
| `npm run build` / `npm start` | Production build, then serve the API and the built web app from one port |
| `npm run db:deploy` | Apply migrations |
| `npm run db:migrate` | Create a new migration after editing `schema.prisma` (development) |
| `npm run db:seed` / `db:seed:demo` | Base data / base data plus sample store data |
| `npm run db:studio` | Browse data in Prisma Studio |
| `npm run db:reset` | Drop, re-migrate and re-seed the database |

## Production

`npm run build && npm start` serves the API and the web app together on `PORT`, so you don't need a separate web server or CORS setup. Set `NODE_ENV=production` and run `npm run db:deploy` before starting. Run it behind HTTPS, because the session cookie is marked `Secure` in production.

With Docker:

```sh
docker compose --profile app up -d --build
docker compose exec app sh -c "cd server && npx tsx prisma/seed.ts"   # first run only: base data and admin account
```

The image applies migrations on start and serves the app at <http://localhost:4000>.

## Workspace layout

```
client/src/
  app/            auth and store-settings providers
  components/     layout (sidebar, topbar), UI kit, shared payment form and status badges
  features/       one folder per page: pos, shifts, sales, products, inventory, purchases, reports, ...
  lib/            API client, KHR/USD formatting, CSV export
  routes/         navigation (with permissions) and route guards
server/
  prisma/         schema, migrations, seed
  src/modules/    one folder per feature: *.schema.ts (zod), *.mapper.ts (DTOs), *.service.ts (rules, transactions), *.routes.ts (thin HTTP)
  src/lib/        stock engine (FEFO batches), pricing, sessions, document numbers, time zones
  tests/          integration tests
shared/src/       DTO types, permission keys, default roles, constants
docs/             architecture, database design, API reference, reference SQL
```

See [docs/system-architecture.md](docs/system-architecture.md), [docs/database-design.md](docs/database-design.md) and [docs/api-documentation.md](docs/api-documentation.md).
