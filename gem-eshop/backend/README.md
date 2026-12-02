# GEMCambo API (backend)

Express 5 + MySQL API for the GEMCambo storefront: auth (email and Telegram), catalog, orders, USD wallet, wishlist, admin, and payments (Bakong KHQR, Stripe cards, Telegram Bot payments) with Telegram admin alerts.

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

## Deploy (free tier: Vercel + Render + Aiven)

- `render.yaml` (repo root) deploys this API to Render; `frontend/vercel.json` deploys the store to Vercel and forwards `/api/*` to Render, so the login cookie stays on the store's domain.
- Database: Aiven free MySQL. Set `MYSQL_SSL=true` and paste Aiven's CA certificate into `MYSQL_SSL_CA`. Tables are created on first start.
- Render sets `PORT`; `API_PORT` is optional there. Keep `TRUST_PROXY=2` (Vercel + Render) so rate limits see real client IPs.
- The free Render plan sleeps when idle: use `TELEGRAM_BOT_UPDATES=webhook` and register it once with Telegram `setWebhook` (URL `https://<api>.onrender.com/api/payments/telegram/webhook`, `secret_token` = `TELEGRAM_WEBHOOK_SECRET`).
- Point the Stripe webhook straight at `https://<api>.onrender.com/api/payments/stripe/webhook`.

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

- **Stripe webhook (local):** `stripe listen --forward-to localhost:3001/api/payments/stripe/webhook` and copy the `whsec_...` into `STRIPE_WEBHOOK_SECRET`. Subscribe to `checkout.session.*`, `charge.refunded`, `refund.created`, and `refund.updated`.
- **Telegram:** invoices are in **Telegram Stars** (Telegram requires Stars for digital goods); `TELEGRAM_STARS_PER_USD` sets the price. Only one process may poll a bot token: use `TELEGRAM_BOT_UPDATES=webhook` in production.

## Order events and alerts

- Every order change is written to `order_events` (created, payment started/paid/failed/expired/mismatch/refunded, admin status changes). Admins can read them at `GET /api/admin/orders/:id/events`.
- Status changes follow fixed rules (`services/orderStatus.ts`): Awaiting payment → Paid/Failed, Failed → Awaiting payment/Paid, Paid → Failed.
- Alerts for the event types in `TELEGRAM_ALERT_EVENTS` are queued in `notifications` in the same transaction and sent to `TELEGRAM_ADMIN_CHAT_ID` by a dispatcher with retries (exponential backoff, up to 8 attempts). Send `/chatid` to your bot to get the chat ID.
- `webhook_events` deduplicates Stripe events and Telegram charges, so redelivered webhooks are never applied twice.
- Wallet top-ups are paid orders ($1–$500 USD) and are credited only in the same transaction that settles a verified payment. `wallet_ledger` is the authoritative signed-amount history; wallet checkout locks the customer row and refuses a negative spendable balance. Credit does not expire or cash out. A successful Stripe refund of a top-up creates a debit ledger entry, which can leave a negative balance if the credit was already spent.
- Admin sales totals are paid purchase orders less individually recorded USD refunds; top-ups are excluded to avoid counting the same funds twice. The Stripe balance endpoint reports available/pending provider funds; Bakong and Telegram are marked unsupported rather than inferred from transaction history.

## Admin & account APIs

Create the first administrator after signing up: `npm run admin:grant -- you@example.com`. Further admins can be managed in the admin panel.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /api/admin/dashboard?days=30`, `GET /api/admin/balances`, `GET /api/admin/integrations` |
| Orders | `GET /api/admin/orders?status&method&q&page`, `GET /api/admin/orders/:id`, `PATCH …/:id/status`, `PUT …/:id/items/:itemId/delivery` |
| Products | `GET/POST /api/admin/products`, `PATCH /api/admin/products/:id`, `POST /api/admin/products/bulk` (show/hide many), `GET/POST /api/admin/categories` |
| Inventory | `GET /api/admin/inventory?level=low\|out\|attention\|tracked\|unlimited`, `GET/PATCH /api/admin/inventory/:productId` (tracking mode, alert threshold), `POST …/:productId/adjustments` (add/remove/set), `POST …/:productId/codes` (one per line), `DELETE …/:productId/codes/:codeId` |
| Operations | `GET /api/admin/search?q`, `GET /api/admin/fulfillment`, `GET /api/admin/activity`, `GET/POST /api/admin/notes`, `DELETE /api/admin/notes/:id`, `GET /api/admin/export/{orders,payments,customers}.csv` |
| Store settings | `GET/PUT /api/admin/settings/store` (announcement, ordering pause, payment method switches); public `GET /api/store/settings` |
| Users | `GET /api/admin/users`, `GET/PATCH /api/admin/users/:id` (role, suspend), `POST /api/admin/users/:id/wallet-adjustments` |
| Support | `GET /api/admin/tickets`, `GET …/:id`, `POST …/:id/replies`, `PATCH …/:id` |
| Payments & alerts | `GET /api/admin/payments`, `GET /api/admin/notifications`, `POST …/test`, `POST …/:id/retry` |
| Customer | `GET /api/wallet`, `POST /api/wallet/topups`, `GET /api/orders/:id` (items, delivered codes, timeline), `GET/POST /api/support/tickets`, `GET …/:id`, `POST …/:id/replies`, `POST …/:id/close`, `GET /api/auth/me/security`, `PUT /api/auth/me/password` |

- **Deliveries:** each order line has a `digital_deliveries` row. Admins mark lines delivered (with a code, key, link or note) once the order is paid; customers see the details on their order page.
- **Inventory:** each product is `unlimited` (default), `count` or `codes`. Stock is taken when an order becomes **Paid** (provider settlement, wallet, or an admin marking it paid) and count stock is returned if a paid order is marked Failed. Codes are not returned, since the customer has seen them. Checkout refuses orders for more units than are in stock. Code-pool products are delivered automatically with the oldest available code; when the pool is empty the item waits in Fulfillment. Every change is in `stock_movements`. Falling to the alert threshold or to zero queues a `stock.low` Telegram alert. A stock error never blocks a payment from being recorded (it runs in a savepoint and is logged).
- **Store settings:** `store_settings` holds admin switches, cached for 15 s. Pausing ordering or turning a payment method off makes new orders with it fail with 409, and `/api/payments/config` stops offering that method.
- **Products:** rows edited or created in the admin panel get `managedBy = 'admin'` and are no longer overwritten by the catalog seed on startup.
- **Users:** `users.status` is `active` or `suspended`; suspended users cannot sign in, order, or open tickets. Admins cannot suspend themselves or remove the last active admin.
- **Support:** `support_messages` holds the conversation; a staff reply sets the ticket to `Answered`, a customer reply reopens it (`Open`). New tickets and customer replies alert the admin chat (`support.created`, `support.reply`).
