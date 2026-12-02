# GEMCambo API (backend)

Express 5 + MySQL API for the GEMCambo storefront: auth (email and Telegram), catalog, orders, wishlist, admin, and payments (Bakong KHQR, Stripe cards, Telegram Bot payments) with Telegram admin alerts.

## Run

```bash
npm install
cp .env.example .env      # MySQL, JWT_SECRET, Bakong settings
npm run dev               # http://localhost:3001, reloads on change
```

MySQL must be running (XAMPP: `/Applications/XAMPP/xamppfiles/bin/mysql.server start`). On startup the API creates or updates the schema and seeds `src/data/catalog.ts`. If something is wrong it exits with a clear message (MySQL down, bad credentials, port in use).

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Start with auto-reload (tsx watch) |
| `build` / `start` | Compile to `dist/`, then run `node dist/index.js` |
| `check` | Lint + typecheck |
| `migrate` / `migrate:prod` | Create/update the schema and seed the catalog, then exit |
| `bakong:check` | Verify Bakong config, token expiry, KHQR generation and API access |
| `admin:grant -- <email> [--revoke]` | Make an existing user an administrator (or remove it) |

## Structure

```
src/
├── index.ts          # Process entry: schema, listen, reconciler, graceful shutdown
├── app.ts            # Express app (helmet, CORS, JSON, /api routes, errors)
├── config/env.ts     # Loads and validates .env (zod)
├── routes/           # index.ts mounts each route group under /api
├── controllers/      # Request validation and responses
├── services/         # Business logic (auth, orders, order events + status rules)
│   ├── payments/     # khqr, stripe, telegram providers; paymentService orchestrator; reconciler
│   └── notifications/ # Telegram bot client, alert messages, outbox dispatcher
├── repositories/     # MySQL queries
├── middleware/       # Auth (required/optional), admin, rate limits, error handler
├── database/         # pool.ts, schema.ts (idempotent setup), errors.ts (startup messages)
├── data/catalog.ts   # Product catalog seed
├── types/            # Catalog types, Express + bakong-khqr declarations
└── scripts/          # migrate, bakongCheck
database/schema.sql   # Reference SQL schema
```

## Bakong notes

- The Bakong API only accepts requests from Cambodian IP addresses.
- API tokens expire every 90 days. `npm run bakong:check` warns 14 days ahead. Renew at https://api-bakong.nbc.gov.kh.
- Customers choose **USD or KHR** before scanning. Catalog prices stay in USD; riel QRs use `BAKONG_KHR_PER_USD` (default 4100) rounded **up** to `BAKONG_KHR_ROUNDING` (default ៛100). Restrict choices with `BAKONG_PAYMENT_CURRENCIES` (e.g. `USD`). Each attempt records its currency, amount and rate, and settlement checks that the transfer matches them.
- Unpaid QRs are re-checked in the background every `BAKONG_RECONCILE_INTERVAL_SECONDS`, so payments are captured even if the customer closes the page.
- Bakong allows about **100 status checks per token per day**. Each open QR is checked at most every `BAKONG_MIN_CHECK_INTERVAL_SECONDS` (30s), and when Bakong reports the limit, checks pause until Cambodia midnight.

## Payment methods

`GET /api/payments/config` reports which methods are enabled; the checkout only shows those.

| Method | Enable with | Confirmed by |
| --- | --- | --- |
| KHQR (Bakong) | `BAKONG_*` | Polling Bakong (`/payments/status` + background reconciler) |
| Card (Stripe Checkout) | `STRIPE_SECRET_KEY` (+ `STRIPE_WEBHOOK_SECRET`) | `checkout.session.completed` webhook, or polling the session |
| Telegram Bot payments | `TELEGRAM_BOT_TOKEN` | Bot `successful_payment` update (polling or webhook) |

- **Stripe webhook (local):** `stripe listen --forward-to localhost:3001/api/payments/stripe/webhook` and copy the `whsec_...` into `STRIPE_WEBHOOK_SECRET`. Subscribe to `checkout.session.*` and `charge.refunded`.
- **Telegram:** invoices are in **Telegram Stars** (Telegram requires Stars for digital goods); `TELEGRAM_STARS_PER_USD` sets the price. Only one process may poll a bot token: use `TELEGRAM_BOT_UPDATES=webhook` in production.

## Order events and alerts

- Every order change is written to `order_events` (created, payment started/paid/failed/expired/mismatch/refunded, admin status changes). Admins can read them at `GET /api/admin/orders/:id/events`.
- Status changes follow fixed rules (`services/orderStatus.ts`): Awaiting payment → Paid/Failed, Failed → Awaiting payment/Paid, Paid → Failed.
- Alerts for the event types in `TELEGRAM_ALERT_EVENTS` are queued in `notifications` in the same transaction and sent to `TELEGRAM_ADMIN_CHAT_ID` by a dispatcher with retries (exponential backoff, up to 8 attempts). Send `/chatid` to your bot to get the chat ID.
- `webhook_events` deduplicates Stripe events and Telegram charges, so redelivered webhooks are never applied twice.

## Admin & account APIs

Create the first administrator after signing up: `npm run admin:grant -- you@example.com`. Further admins can be managed in the admin panel.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /api/admin/dashboard?days=30`, `GET /api/admin/integrations` |
| Orders | `GET /api/admin/orders?status&method&q&page`, `GET /api/admin/orders/:id`, `PATCH …/:id/status`, `PUT …/:id/items/:itemId/delivery` |
| Products | `GET/POST /api/admin/products`, `PATCH /api/admin/products/:id`, `GET /api/admin/categories` |
| Users | `GET /api/admin/users`, `GET/PATCH /api/admin/users/:id` (role, suspend) |
| Support | `GET /api/admin/tickets`, `GET …/:id`, `POST …/:id/replies`, `PATCH …/:id` |
| Payments & alerts | `GET /api/admin/payments`, `GET /api/admin/notifications`, `POST …/test`, `POST …/:id/retry` |
| Customer | `GET /api/orders/:id` (items, delivered codes, timeline), `GET/POST /api/support/tickets`, `GET …/:id`, `POST …/:id/replies`, `POST …/:id/close`, `GET /api/auth/me/security`, `PUT /api/auth/me/password` |

- **Deliveries:** each order line has a `digital_deliveries` row. Admins mark lines delivered (with a code, key, link or note) once the order is paid; customers see the details on their order page.
- **Products:** rows edited or created in the admin panel get `managedBy = 'admin'` and are no longer overwritten by the catalog seed on startup.
- **Users:** `users.status` is `active` or `suspended`; suspended users cannot sign in, order, or open tickets. Admins cannot suspend themselves or remove the last active admin.
- **Support:** `support_messages` holds the conversation; a staff reply sets the ticket to `Answered`, a customer reply reopens it (`Open`). New tickets and customer replies alert the admin chat (`support.created`, `support.reply`).
