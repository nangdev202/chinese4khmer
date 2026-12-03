# Database design

PostgreSQL via Prisma (`server/prisma/schema.prisma`).

- **Access:** `Role` (with a `permissions` string array of keys from `@grocery/shared`), `User`
- **Catalog:** `Category`, `Unit` (`allowsDecimal` for weighed items), `Product` (prices, `taxRate`, cached `stockQuantity`, `reorderLevel`)
- **Parties:** `Supplier`, `Customer`
- **Stock:** `InventoryMovement`, an append-only ledger
- **Trading:** `Purchase` / `PurchaseItem` (DRAFT → ORDERED → RECEIVED), `Sale` / `SaleItem` (cashier, payment method, discount, amount paid, change)
- **Operations:** `Expense`, `FinanceTransaction`, `Setting`

## Rules

- Money uses `Decimal(12,2)` and quantities `Decimal(12,3)`. Never use floats.
- **Stock:** `InventoryMovement.quantity` is signed (+ in, − out). Every stock change writes a movement *and* updates `Product.stockQuantity` in the same transaction, recording `balanceAfter`. Movements link to their source document through `referenceType` + `referenceId`.
- `SaleItem.name` snapshots the product name so old receipts stay accurate after renames.
- Prefer deactivating (`isActive = false`) over deleting records that history refers to.
- Create and review a migration (`npm run db:migrate`) for every schema change.

## Seed data

`npm run db:seed` upserts the Admin, Manager, and Cashier roles with their default permissions, common units, and starter categories. It does not create users or credentials.
