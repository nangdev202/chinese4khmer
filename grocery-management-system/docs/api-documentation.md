# API documentation

Base path: `/api`. All bodies are JSON. Response shapes are the TypeScript types in `shared/src/types`.

## Conventions

- Success: `{ "data": ... }`. Lists add `"meta": { "page", "pageSize", "total", "totalPages" }`.
- Pagination query: `page` (default 1), `pageSize` (default 20, max 100).
- **IDs** are database `BIGINT`s sent as **strings** (`"42"`), both in responses and in request bodies.
- **Money** is a JSON number. Amounts in riel (`…Khr`, sale totals) are whole numbers. USD amounts have up to 2 decimals. A price or payment always comes with its `currencyCode` (`KHR` or `USD`).
- **Quantities** have up to 3 decimals. Stock, batches and movements are in the product's **base unit**. Sale and purchase lines are in the unit sold or bought, which has a `conversionToBase`.
- **Rates** such as tax are fractions (`0.1` = 10%).
- Date ranges: `from` and `to` as `YYYY-MM-DD`, both inclusive, in the **store's time zone** (default `Asia/Phnom_Penh`). Without them, lists default to the last 30 days.
- Errors: `{ "error": { "code", "message", "details?" } }`. Every response carries an `X-Request-Id` header that matches the server log line.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Body, query, or params failed validation; `details` lists `{ path, message }` |
| 400 | feature-specific | e.g. `EXPIRY_REQUIRED`, `NO_PRICE`, `WHOLE_UNITS_ONLY`, `INSUFFICIENT_PAYMENT`, `NO_EXCHANGE_RATE` |
| 401 | `UNAUTHORIZED` | Not signed in, session expired or revoked, or account deactivated |
| 403 | `FORBIDDEN` | Signed in, but no role grants the permission |
| 404 | `NOT_FOUND` | Unknown route or record |
| 409 | `DUPLICATE` | A unique field (SKU, barcode, username, email, code, name) already exists |
| 409 | feature-specific | e.g. `INSUFFICIENT_STOCK`, `CREDIT_LIMIT_EXCEEDED`, `OVERPAYMENT`, `INVALID_STATUS`, `SELF_LOCKOUT` |
| 429 | `TOO_MANY_ATTEMPTS` | Too many sign-in attempts |
| 503 | `DATABASE_UNAVAILABLE` | MySQL cannot be reached |

## Authentication

`POST /auth/login` sets the httpOnly cookie `gms_session`, a random token whose SHA-256 is stored in `user_sessions`. Browsers send it automatically. Every route except health and auth requires a session. The **Permission** column lists the keys that grant access; any one of them is enough.

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/auth/login` | `{ login, password }`. `login` is the username or email. Returns `AuthUser` (roles and the union of their permissions). Rate limited |
| `POST` | `/auth/logout` | Revokes this session |
| `POST` | `/auth/logout-others` | Revokes your other sessions |
| `GET` | `/auth/me` | Current user, or `{ data: null }` when signed out |
| `POST` | `/auth/change-password` | `{ currentPassword, newPassword }` (min 8). Revokes your other sessions |
| `GET` | `/auth/sessions` | Your open sessions (device, IP, last used); `current` marks this one |
| `DELETE` | `/auth/sessions/:id` | Sign out one of your sessions |
| `GET`, `PATCH` | `/auth/profile` | Your own profile. `PATCH { fullName, email?, phone? }`; username and roles are changed by an admin |

`GET /health` is a liveness check. `GET /health/ready` returns `200` when the database responds and `503` otherwise.

## Endpoints

### Dashboard and reports

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/dashboard/me` | signed in | Your own day: sales, net, cash taken and credit given today, this month, your open shift, your recent sales, open online orders (`null` without `online_orders.manage`) |
| `GET` | `/dashboard` | `dashboard.view` | Today vs yesterday, month vs last month (% change), 14-day trend, best sellers, low stock, expiring batches, receivables, payables, recent sales, USD rate |
| `GET` | `/reports/sales` | `reports.view` | `from`, `to`. Net of returns; profit uses the actual batch cost of each sale |
| `GET` | `/reports/inventory` | `reports.view`, `inventory.view` | Value at cost and retail, low stock, expiring, expired, damaged |
| `GET` | `/reports/receivables` | `reports.view`, `customers.collect` | Who owes what, oldest unpaid sale |
| `GET` | `/reports/profit-loss` | `reports.view` | `from`, `to`. Net sales − cost of goods = gross profit; − stock losses (damaged, expired, count differences, unsellable returns) − expenses by category = net profit; by month |
| `GET` | `/reports/purchases` | `reports.view` | `from`, `to`. Ordered, received (landed cost), returned and paid; by supplier (with current balance), product and day; total payables |
| `GET` | `/reports/daily` | `reports.view`, `finance.view` | `date` (default today). End-of-day report: sales, returns and voids, payments by method and currency, by cashier and hour, cash in/out per account, expenses, goods received, till shifts |

### Catalog

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/products` | `products.view`, `sales.create`, `purchases.create`, `inventory.view` | `search` (name, SKU, barcode), `categoryId`, `brandId`, `stock` (`in_stock`, `low_stock`, `out_of_stock`), `active`, `trackExpiry`, `sort` (`name`, `sku`, `stock`, `updated`) |
| `GET` | `/products/catalog` | `sales.create` | Every sellable product with units, barcodes, prices and stock, for the POS |
| `GET` | `/products/lookup/:code` | as list | Barcode of any unit → `{ product, productUnitId }`; a SKU matches the base unit |
| `GET` | `/products/:id` | as list | |
| `POST` | `/products` | `products.create` | `ProductInput`: `sku`, `name`, `baseUnitId`, `units[]` (first is the base unit, conversion 1; each has `barcodes[]`, `priceCurrency`, `retailPrice`, `wholesalePrice`), `taxRate`, `reorderLevel`, `trackExpiry`, `allowNegativeStock`, `openingStock?` `{ quantity, unitCostKhr, batchNo?, expiryDate? }` |
| `PATCH` | `/products/:id` | `products.update` | Price changes close the old price row (history kept). The base unit is locked once stock has moved |
| `DELETE` | `/products/:id` | `products.delete` | `409` if it has any history; deactivate instead |
| `GET` | `/products/:id/prices` | as list | Price history of every unit (retail and wholesale, with effective dates) |
| `POST` | `/products/bulk-prices` | `products.update` | `{ productIds? \| categoryId?, priceType, percent, roundTo?, dryRun? }`. Raises or lowers current prices by a percentage; KHR prices round to the cash step. History is kept |
| `POST` | `/products/import` | `products.create` | `{ rows: ProductImportRow[] (max 1,000), dryRun?, updateExisting? }`. One base unit per row (matched by unit name or symbol); categories and brands are created by name; optional opening stock. Each row succeeds or fails on its own; the result lists every row |
| `GET`, `POST`, `PATCH`, `DELETE` | `/categories[/:id]` | read: catalog readers; write: `products.update`, `products.create` | `{ name, description?, parentId?, isActive? }`. Rejects parent cycles |
| `GET`, `POST`, `PATCH`, `DELETE` | `/brands[/:id]` | same | `{ name, isActive? }` |
| `GET`, `POST`, `PATCH`, `DELETE` | `/units[/:id]` | same | `{ name, symbol, allowsDecimal? }` |

### Inventory

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/inventory/batches` | `inventory.view` | `view` (`in_stock`, `expiring`, `expired`, `quarantined`, `all`), `productId`, `search`. Includes `daysToExpiry` |
| `PATCH` | `/inventory/batches/:id` | `inventory.adjust` | `{ status?: ACTIVE \| QUARANTINED, batchNo?, expiryDate?, reason }`. Quarantined batches are never sold (recalls, suspected damage) but can still be written off; releasing restores ACTIVE or EXPIRED by date |
| `GET` | `/inventory/movements` | `inventory.view` | `productId`, `type`, `search`, `from`, `to`. Each row has `balanceAfter` |
| `GET` | `/inventory/adjustments[/:id]` | `inventory.view` | `reason` |
| `POST` | `/inventory/adjustments` | `inventory.adjust` | `{ reason, notes?, items: [{ productId, quantity (signed, base units), batchId?, unitCostKhr?, expiryDate? }] }`. Removals take the given batch or FEFO; additions create a batch |
| `POST` | `/inventory/write-off-expired` | `inventory.adjust` | Writes off every expired batch with stock (`EXPIRED` adjustment) |

### Purchasing

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/purchases` | `purchases.view`, `purchases.create` | `search`, `status`, `paymentStatus`, `supplierId` |
| `GET` | `/purchases/:id` | same | Items, receipts (with `returnableBase`), payments, returns, `receivedKhr`, `paidKhr`, `balanceKhr` |
| `POST` | `/purchases` | `purchases.create` | `{ supplierId, currencyCode, exchangeRate?, orderDate?, expectedAt?, discount?, tax?, notes?, items: [{ productUnitId, quantity, unitCost }] }` → DRAFT |
| `PUT` | `/purchases/:id` | `purchases.create` | Replace a DRAFT or ORDERED order |
| `POST` | `/purchases/:id/order`, `/cancel` | `purchases.create` | DRAFT → ORDERED; DRAFT/ORDERED → CANCELLED |
| `DELETE` | `/purchases/:id` | `purchases.create` | Unpaid drafts only |
| `POST` | `/purchases/:id/receive` | `purchases.receive` | `{ items: [{ purchaseItemId, quantity, batchNo?, expiryDate? }] }`. Creates a goods receipt and one batch per line at landed KHR cost (discount and tax spread by value). Expiry is required for expiry-tracked products. → PARTIALLY_RECEIVED or RECEIVED |
| `POST` | `/purchases/:id/receive-all` | `purchases.receive` | Receive everything outstanding (no expiry-tracked lines) |
| `POST` | `/purchases/:id/payments` | `purchases.pay` | `{ paymentMethodId, amount, currencyCode, cashAccountId?, referenceNo? }`. `409 OVERPAYMENT` beyond what was received |
| `POST` | `/purchases/:id/returns` | `purchases.receive` | `{ reason?, items: [{ goodsReceiptItemId, quantityBase }] }`. Stock leaves the receipt's batch |
| `GET`, `POST`, `PATCH`, `DELETE` | `/suppliers[/:id]` | read: `suppliers.view`, purchasing; write: `suppliers.manage` | Auto code `SUP-00001`; `openingBalanceKhr`; list includes `balanceKhr` |
| `GET` | `/suppliers/:id/statement` | as read | `from`, `to` (default 90 days). Receipts, payments and returns with a running balance owed |

### Selling

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `POST` | `/sales/quote` | `sales.create` | Same body as a sale without payments. Returns the server's prices and total |
| `POST` | `/sales` | `sales.create` | `SaleInput`: `{ clientTransactionId?, customerId?, saleType?, items: [{ productUnitId, quantity, discount? }], discount?, payments: [{ paymentMethodId, amount, currencyCode }], deviceUuid? }`. The server prices everything in KHR (USD prices at the current rate), rounds the total down to the cash step, and takes stock FEFO from non-expired batches. Only cash may be overpaid; change is given in KHR. Paying less than the total needs a customer and `allowCreditSales`, within the credit limit. Idempotent on `clientTransactionId` (a retry returns `200` with the same sale) |
| `GET` | `/sales` | `sales.view` | `search`, `status`, `paymentStatus`, `customerId`, `cashier` (`me`, `all`), `from`, `to` |
| `GET` | `/sales/:id` | `sales.view`, `sales.create` | Items, payments, returns |
| `POST` | `/sales/:id/payments` | `customers.collect`, `sales.create` | Pay down a sale's balance |
| `POST` | `/sales/:id/returns` | `sales.return` | `{ items: [{ saleItemId, quantity, condition: SELLABLE \| DAMAGED \| EXPIRED \| DISPOSED }], reason?, paymentMethodId? }`. Sellable goods go back into their original batches. The refund reduces any balance owed first; the rest is paid out |
| `POST` | `/sales/:id/void` | `sales.void` | `{ reason }`. Completed sales without returns only. Restocks everything and reverses all payments |
| `POST` | `/sync/sales` | `sales.create` | `{ deviceUuid, deviceName, operations: [{ clientOperationId, payload: SaleInput }] }` (max 100). Applies offline sales once per operation. Shortfalls in stock or credit are applied anyway and flagged. Returns `SyncResult[]` (`APPLIED`, `CONFLICT`, `REJECTED`) |
| `GET`, `POST`, `PATCH`, `DELETE` | `/customers[/:id]` | read: `customers.view`, `customers.manage`, `sales.create`; write: `customers.manage` | Auto code `CUS-00001`; `priceType`, `creditLimitKhr`, `openingBalanceKhr`; filters `search`, `active`, `owing`; includes `balanceKhr`, `saleCount`, `totalSpentKhr` |
| `POST` | `/customers/:id/payments` | `customers.collect` | Collect debt: oldest unpaid sales first, then the opening balance |
| `GET` | `/customers/:id/statement` | as read | `from`, `to` (default 90 days). Sales, payments, returns, refunds and opening-balance payments with a running balance; its closing balance always equals `balanceKhr` |

### Till shifts

Cash a user takes or pays out while their shift is open is tagged with the shift. Expected drawer cash = opening float + those cash-drawer movements, per currency.

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/shifts` | `sales.create`, `finance.view` | `status`, `userId`, `from`, `to`. Cashiers only see their own shifts |
| `GET` | `/shifts/current` | `sales.create` | Your open shift with live expected cash, or `null` |
| `POST` | `/shifts/open` | `sales.create` | `{ openingFloatKhr, openingFloatUsd?, deviceUuid?, notes? }`. One open shift per user (`409 SHIFT_ALREADY_OPEN`) |
| `POST` | `/shifts/current/cash` | `sales.create` | `{ direction, amount, currencyCode, description }`. Pay-in or pay-out from the drawer; a pay-out cannot exceed expected cash |
| `GET` | `/shifts/:id` | own, or `finance.view` | Payments by method, drawer movements, returns, voids, credit sales |
| `POST` | `/shifts/:id/close` | own, or `finance.manage` | `{ countedKhr, countedUsd?, notes?, postDifference? = true }`. Freezes expected and counted cash; over/short is posted to the drawer accounts |

With the store setting `requireOpenShift`, `POST /sales` returns `409 NO_OPEN_SHIFT` until the cashier opens a shift. Offline sales that sync later are never blocked.

### Money

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET`, `POST`, `PATCH` | `/expenses/categories[/:id]` | read: `expenses.view`; write: `expenses.manage` | |
| `GET` | `/expenses` | `expenses.view`, `expenses.manage` | `search`, `categoryId`, `status` (`POSTED`, `VOIDED`, `all`), `from`, `to`; `meta.totalKhr` |
| `POST` | `/expenses` | `expenses.manage` | `{ expenseCategoryId, paymentMethodId, cashAccountId?, expenseDate, description, amount, currencyCode }`. Pays out of a cash account |
| `PATCH` | `/expenses/:id` | `expenses.manage` | Description and category only |
| `POST` | `/expenses/:id/void` | `expenses.manage` | `{ reason }`. Puts the money back |
| `GET` | `/finance/accounts` | `finance.view`, `finance.manage` | Cash accounts with balances |
| `GET` | `/finance/transactions` | same | `cashAccountId`, `type`, `direction`, `search`, `from`, `to` |
| `GET` | `/finance/summary` | same | `from`, `to`: in, out, net, by type, daily, accounts |
| `POST` | `/finance/transactions` | `finance.manage` | `{ cashAccountId, direction, type? (OPENING, OTHER_IN, OTHER_OUT), amount, description }` |
| `POST` | `/finance/transfers` | `finance.manage` | `{ fromAccountId, toAccountId, amount, description? }`, converting through KHR between currencies |

### Administration

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET`, `POST`, `PATCH`, `DELETE` | `/users[/:id]` | `users.manage` | `{ username, fullName, email?, phone?, password?, roleIds[], isActive? }`. A password reset or deactivation revokes that user's sessions. You cannot lock yourself out |
| `GET`, `POST`, `PATCH`, `DELETE` | `/roles[/:id]` | `users.manage` | `{ name, description?, permissions[] }`. Built-in roles cannot be deleted |
| `GET` | `/roles/permissions` | `users.manage` | Every permission key with its module and description |
| `GET` | `/users/:id/sessions` | `users.manage` | A user's open sessions |
| `POST` | `/users/:id/logout` | `users.manage` | Sign a user out everywhere |
| `GET` | `/devices` | `settings.manage` | Tills that have synced, with sale counts and sync issues |
| `PATCH` | `/devices/:id` | `settings.manage` | `{ name?, isActive? }`. A disabled till's sync is refused (`403 DEVICE_DISABLED`) |
| `GET` | `/devices/sync-operations` | `settings.manage` | `deviceId`, `status`, `issues=true` (rejected, conflicting, or applied with a stock/credit warning) |
| `GET` | `/audit-logs` | `audit.view` | `action`, `entityType` |
| `GET` | `/settings` | signed in | Store details, time zone, rounding, tax, expiry warning, flags, current USD rate |
| `PUT` | `/settings` | `settings.manage` | `StoreSettingsInput` |
| `GET` | `/settings/currencies`, `/settings/warehouses` | signed in | |
| `GET`, `POST` | `/settings/exchange-rates` | read: signed in; write: `settings.manage` | `{ rate, effectiveAt?, source? }` (KHR per USD). Rates are history |
| `GET`, `POST`, `PATCH` | `/settings/payment-methods[/:id]` | read: signed in; write: `settings.manage` | `{ code, name, accountType: CASH \| BANK \| DIGITAL_WALLET, isActive }` |
| `GET`, `POST`, `PATCH` | `/settings/cash-accounts[/:id]` | read: signed in; write: `settings.manage`, `finance.manage` | `{ name, type, currencyCode, isActive }`; `?all=true` includes inactive |
| `GET` | `/admin/overview` | `users.manage`, `settings.manage` | Staff active in the last 15 minutes (with open shift), open sessions, user/customer/online-account counts, shoppers online, online orders open and today, till and sync health, database status |
| `DELETE` | `/admin/sessions/:id` | `users.manage`, `settings.manage` | Sign out any staff session. Audited |

### Online orders (staff)

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/online-orders` | `online_orders.manage` | `status` (a status or `open`), `fulfilment`, `search` (order no., name, phone), `from`, `to`. Open orders oldest first |
| `GET` | `/online-orders/counts` | `online_orders.manage` | Open orders per status (for the sidebar badge) |
| `GET` | `/online-orders/:id` | `online_orders.manage` | With items and timeline timestamps |
| `POST` | `/online-orders/:id/status` | `online_orders.manage` | `{ status: CONFIRMED \| READY \| OUT_FOR_DELIVERY }`. `PENDING → CONFIRMED → READY → OUT_FOR_DELIVERY` (delivery only); anything else is `409 INVALID_STATUS` |
| `POST` | `/online-orders/:id/cancel` | `online_orders.manage` | `{ reason }`. Releases the reserved stock |
| `POST` | `/online-orders/:id/complete` | `online_orders.manage` + `sales.create` | `{ payments[], notes? }`. Records a normal sale for the customer at the prices quoted when the order was placed, taking stock FEFO. With no payments the sale goes on the customer's account (credit rules apply) |
| `GET`, `PUT` | `/customers/:id/online-access` | `customers.manage`, `online_orders.manage` | A customer's shop sign-in. `PUT { phone?, password?, isActive? }` creates it, resets the password or switches it off; each change signs the shopper out |

## Online shop (public)

Mounted at `/api/shop`. Shoppers sign in with a phone number and password and get the httpOnly cookie `gms_shop` (30 days, hashed in `customer_sessions`). It is separate from staff sessions: a shopper cookie never opens a staff route and a 401 from the shop never signs staff out. While **Settings → Online shop** is off, every route except `/info`, `/auth/me` and `/auth/logout` returns `503 SHOP_CLOSED`. Wholesale customers see wholesale prices.

| Method | Path | Shopper | Notes |
| --- | --- | --- | --- |
| `GET` | `/shop/info` | – | Store name, contact, whether the shop is open, pickup/delivery, minimum order, pay-on-account, notice, USD rate |
| `GET` | `/shop/categories` | – | Active categories with products for sale, with counts |
| `GET` | `/shop/products` | – | `search` (name, SKU, brand, barcode), `categoryId` (includes subcategories), `sort: name \| newest`, paging. Each unit with this shopper's price; stock status from sellable batches minus open online orders |
| `GET` | `/shop/products/:id` | – | |
| `POST` | `/shop/cart/quote` | – | `{ items: [{ productUnitId, quantity }] }`. Server prices, totals and order-blocking `problems` (sold out, not enough left, below the minimum) |
| `POST` | `/shop/auth/register` | – | `{ name, phone, password, email?, address? }`. Creates the customer and signs in. A phone that already belongs to a customer is `409`; staff turn on access for existing customers. Rate limited |
| `POST` | `/shop/auth/login` | – | `{ phone, password }`. Rate limited |
| `POST` | `/shop/auth/logout` | – | |
| `GET` | `/shop/auth/me` | – | The shopper (balance, credit limit, available credit) or `{ data: null }` |
| `GET`, `PATCH` | `/shop/account` | yes | `PATCH { name, email?, address? }` |
| `POST` | `/shop/account/password` | yes | `{ currentPassword, newPassword }`. Signs out other devices |
| `GET` | `/shop/account/purchases[/:id]` | yes | The shopper's receipts (in store and online) |
| `GET` | `/shop/account/statement` | yes | `from`, `to`. Same statement staff see |
| `POST` | `/shop/orders` | yes | `ShopOrderInput`: `clientOrderId?` (retries return the same order), `items`, `fulfilment: PICKUP \| DELIVERY` (delivery needs `deliveryAddress`), `paymentPreference: CASH \| TRANSFER \| ACCOUNT` (within available credit), contact, `preferredTime?`, `notes?`. Re-prices and re-checks stock under a row lock; `409 CART_PROBLEM` lists what changed |
| `GET` | `/shop/orders[/:id]` | yes | `status: open \| done` |
| `POST` | `/shop/orders/:id/cancel` | yes | `{ reason? }`. Only while `PENDING`; after the store confirms it is `409` |
