# Database design

MySQL 8.0.16+ or MariaDB 10.4+, character set `utf8mb4`, collation `utf8mb4_unicode_ci`. Prisma owns the schema: [schema.prisma](../server/prisma/schema.prisma), applied by the migrations in `server/prisma/migrations`. [database/grocery_management.sql](database/grocery_management.sql) is a readable copy of the full DDL.

## Conventions

- Table and column names are `snake_case`. Primary keys are `BIGINT UNSIGNED AUTO_INCREMENT`, and the API sends them as strings.
- **Money** is `DECIMAL(18,2)` with a `currency_code`. Every document stores the `exchange_rate_to_khr` it used and a KHR total, so reports never depend on today's rate. KHR is the base currency, and the store keeps a USD rate history.
- **Quantities** are `DECIMAL(18,3)`. Columns ending in `_base` are in the product's base unit (bottle, kg). Sale and purchase lines also keep the quantity in the unit actually used.
- Timestamps are `DATETIME(3)` in UTC. Business days use the store's time zone.
- Business rules that Prisma cannot express are `CHECK` constraints appended to the migration. Examples: positive amounts and rates, `quantity_returned_base <= quantity_base`, `quantity_remaining_base <= quantity_received_base`, the base unit has conversion 1, and movement direction matches its type.

## Tables

| Group | Tables |
| --- | --- |
| Store and settings | `stores`, `store_settings`, `warehouses`, `currencies`, `exchange_rates`, `document_sequences` |
| Users and access | `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_sessions`, `audit_logs` |
| Catalog | `categories` (tree), `brands`, `units`, `products`, `product_units` (conversion to base), `product_barcodes` (any unit), `product_prices` (retail and wholesale per unit, KHR or USD, effective dated) |
| Parties | `customers` (price type, credit limit, opening balance), `suppliers` |
| Inventory | `inventory_stocks` (on hand and average cost per product and warehouse), `stock_batches` (batch no., expiry, remaining, cost), `inventory_movements` (ledger with `balance_after_base`), `stock_adjustments`, `stock_adjustment_items` |
| Purchasing | `purchase_orders`, `purchase_items`, `goods_receipts`, `goods_receipt_items` (one batch each), `purchase_payments`, `purchase_returns`, `purchase_return_items` |
| Sales | `sales`, `sale_items`, `sale_item_batches` (which batches each line used), `sale_payments`, `sales_returns`, `sales_return_items` |
| Money | `payment_methods`, `cash_accounts` (type × currency), `cash_transactions`, `expense_categories`, `expenses` |
| Till shifts | `cash_shifts` (opening float, expected, counted and over/short per currency); `sales.shift_id` and `cash_transactions.shift_id` tag what happened during a shift |
| Offline sync | `devices`, `sync_operations` (unique per device and client operation id) |
| Online shop | `customer_accounts` (one per customer, unique digits-only login phone, bcrypt hash), `customer_sessions` (hashed shopper tokens), `online_orders` (unique `order_no` `WEB-…` and `client_order_id`, status timestamps, `sale_id` once completed), `online_order_items` (unit, quantity, conversion and KHR price snapshots) |

### Status values

- Purchase: `DRAFT → ORDERED → PARTIALLY_RECEIVED → RECEIVED`, or `CANCELLED`.
- Sale: `COMPLETED`, `PARTIALLY_RETURNED`, `RETURNED`, `VOIDED`.
- Payment status (sales and purchases): `UNPAID`, `PARTIAL`, `PAID`.
- Batch: `ACTIVE`, `DEPLETED`, `EXPIRED`, `QUARANTINED`.
- Movement types: `OPENING`, `PURCHASE_IN`, `SALE_OUT`, `SALE_RETURN_IN`, `PURCHASE_RETURN_OUT`, `DAMAGE_OUT`, `EXPIRED_OUT`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `TRANSFER_IN`, `TRANSFER_OUT`.
- Return condition: `SELLABLE` (back into the original batch), `DAMAGED`, `EXPIRED`, `DISPOSED` (written off).
- Sync: `RECEIVED`, `APPLIED`, `CONFLICT`, `REJECTED`.
- Shift: `OPEN`, `CLOSED` (a CHECK ties `closed_at` to the status).
- Online order: `PENDING → CONFIRMED → READY → OUT_FOR_DELIVERY` (delivery) `→ COMPLETED`, or `CANCELLED` (by the store or, while pending, the customer). Open orders don't move stock; they reserve it, so the shop subtracts them from sellable batch stock. Completing creates a normal sale.

## Rules the data follows

- **Stock:** `inventory_stocks.quantity_on_hand_base` always equals the sum of the movements, and the sum of batch remainders plus any negative backlog. Every change locks the stock row first. Average cost is weighted on each receipt.
- **FEFO:** outgoing stock takes the batch with the earliest expiry first; batches without an expiry come last. Sales skip expired batches. Only offline sync and products with `allow_negative_stock` may oversell. They use expired batches before going below zero.
- **Pricing:** the price comes from `product_prices` for the unit and price type that is current at sale time. A USD price converts at the sale's rate. The total is rounded down to the store's cash step (100 ៛ by default). The order discount is spread over lines by value.
- **Payments:** each payment stores its currency, rate and KHR value. Only cash may exceed the total, and change goes back in KHR. A sale with a balance owed needs a customer, credit sales enabled, and room under the credit limit.
- **Shifts:** one open shift per user (enforced by locking the user row). Expected cash = opening float + the shift's cash-drawer transactions. Closing posts over/short as `OTHER_IN` / `OTHER_OUT` on the drawer account.
- **Statements** are rebuilt from documents. Debt payments split their cash entry into the part applied to sales (`reference_type = CUSTOMER`) and the part applied to the opening balance (`CUSTOMER_OPENING`), so the original opening balance can be recovered.
- **Expiry dates** are compared with today in the store's time zone. An hourly job marks past-expiry batches `EXPIRED`. `QUARANTINED` batches are skipped by sales and FEFO but can be written off explicitly.
- **Document numbers** come from `document_sequences`, incremented atomically per prefix and store-local day, for example `SAL-20261203-0001`, `PO-…`, `GRN-…`. A rolled-back transaction releases its number. Customer and supplier codes use a running counter (`CUS-00001`).
- **History** is never deleted once used. Products, customers and suppliers with history can only be deactivated. Price changes close the old price row. Sales are voided and expenses are voided with a reason.

## Review of the original `grocery_management.sql`

The original design was kept: KHR base with USD, retail and wholesale prices, multi-unit products, barcodes, expiry batches and offline sync. These changes were made:

| Area | Change |
| --- | --- |
| Compatibility | `utf8mb4_unicode_ci` instead of `utf8mb4_0900_ai_ci`, so the schema also runs on MariaDB and XAMPP |
| Integrity | Category names are unique overall. The original `(parent_id, name)` unique key allowed duplicate top-level names, because `NULL` parents never collide. Added foreign keys for the batch on `purchase_return_items` and for the store's base currency. Added the `CHECK` constraints above |
| Sales | `payment_status`, paid amount in KHR, the `usd_rate_snapshot`, change in KHR, refunded total, and void fields (who, when, why). `client_transaction_id` makes retries idempotent |
| FEFO | New `sale_item_batches` table, so returns restock the exact batches and profit uses actual batch cost |
| Inventory | `balance_after_base` on every movement. `reorder_level_base`, `tax_rate`, `track_expiry` and `allow_negative_stock` on products |
| Purchasing | Payment status, received quantity per line, goods receipts that create batches at landed KHR cost, and supplier opening balances |
| Customers | Codes, price type, credit limit and opening balance |
| Auth | Refresh tokens replaced by `user_sessions` (hashed, revocable). Users can have several roles. Permission keys use dots (`sales.void`) |
| Numbering | `document_sequences` for per-day document numbers that stay unique across concurrent tills |
| Cash control | `cash_shifts` for till sessions with float, count and over/short (migration `20261204000000_cash_shifts`) |

## Seed data

- `npm run db:seed`: currencies (KHR, and USD at 4,100), the store and its main warehouse, settings, units, payment methods (cash, bank transfer, KHQR, card, other), cash accounts per currency, expense categories, permissions, the Admin, Manager and Cashier roles, and the admin user. It is safe to run again.
- `npm run db:seed:demo`: the above plus categories, brands, about 35 products with multi-unit prices and barcodes, customers, suppliers, purchase orders received into dated batches, and a month of sales, returns, expenses and debt payments. Staff: `manager`, `sokha` and `dara` (`Password123!`).
