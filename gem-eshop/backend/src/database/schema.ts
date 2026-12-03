/**
 * Idempotent schema setup and catalog seed, run on every startup and by `npm run migrate`.
 * Tables are created if missing and new columns/indexes are added in place, so existing
 * data is never dropped. database/schema.sql documents the resulting schema.
 */
import type mysql from 'mysql2/promise'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { catalogProducts } from '../data/catalog.js'
import { getMySQLPool } from './pool.js'

async function ensureColumn(
  connection: mysql.Pool,
  table: string,
  column: string,
  definition: string,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  )
  if (rows.length === 0) {
    await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`)
  }
}

async function ensureIndex(
  connection: mysql.Pool,
  table: string,
  index: string,
  definition: string,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, index],
  )
  if (rows.length === 0) {
    await connection.query(`ALTER TABLE \`${table}\` ADD ${definition}`)
  }
}

export async function ensureSchema() {
  const connection = await getMySQLPool()

  await connection.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      phone VARCHAR(50) NULL,
      street VARCHAR(100) NULL,
      city VARCHAR(50) NULL,
      postalCode VARCHAR(20) NULL,
      country VARCHAR(50) NULL,
      passwordHash VARCHAR(255) NULL,
      telegramId VARCHAR(64) NULL UNIQUE,
      isAdmin BOOLEAN NOT NULL DEFAULT FALSE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `)

  await connection.query('ALTER TABLE users MODIFY COLUMN passwordHash VARCHAR(255) NULL')
  await ensureColumn(connection, 'users', 'telegramId', 'VARCHAR(64) NULL UNIQUE')
  await ensureColumn(connection, 'users', 'phone', 'VARCHAR(50) NULL')
  await ensureColumn(connection, 'users', 'street', 'VARCHAR(100) NULL')
  await ensureColumn(connection, 'users', 'city', 'VARCHAR(50) NULL')
  await ensureColumn(connection, 'users', 'postalCode', 'VARCHAR(20) NULL')
  await ensureColumn(connection, 'users', 'country', 'VARCHAR(50) NULL')
  // Account state managed from the admin panel: suspended users cannot sign in or order.
  await ensureColumn(connection, 'users', 'status', "VARCHAR(20) NOT NULL DEFAULT 'active'")
  await ensureColumn(connection, 'users', 'lastLoginAt', 'DATETIME NULL')

  await connection.query(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      contactName VARCHAR(100) NULL,
      phone VARCHAR(50) NULL,
      email VARCHAR(254) NULL,
      address VARCHAR(500) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'active',
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_suppliers_status_name (status, name)
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS expense_categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `)
  await connection.execute(
    `INSERT IGNORE INTO expense_categories (name) VALUES
      ('Rent'), ('Utilities'), ('Transport'), ('Salaries'), ('Packaging'), ('Other')`,
  )

  await connection.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE,
      slug VARCHAR(50) NOT NULL UNIQUE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(100) PRIMARY KEY,
      categoryId INT NOT NULL,
      name VARCHAR(255) NOT NULL,
      price DECIMAL(10, 2) NOT NULL,
      priceLabel VARCHAR(100) NOT NULL,
      badge VARCHAR(100) NULL,
      art VARCHAR(100) NOT NULL,
      image VARCHAR(255) NOT NULL,
      symbol VARCHAR(32) NOT NULL,
      detail TEXT NOT NULL,
      sourceUrl VARCHAR(2048) NULL,
      isActive BOOLEAN NOT NULL DEFAULT TRUE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_products_category_active (categoryId, isActive),
      CONSTRAINT fk_products_category FOREIGN KEY (categoryId) REFERENCES categories(id)
    ) ENGINE=InnoDB
  `)
  await ensureColumn(connection, 'products', 'sourceUrl', 'VARCHAR(2048) NULL')
  // 'seed' rows follow src/data/catalog.ts on every start; 'admin' rows were edited in the admin
  // panel (or created there) and are never overwritten by the seed.
  await ensureColumn(connection, 'products', 'managedBy', "VARCHAR(10) NOT NULL DEFAULT 'seed'")

  const categories = [...new Set(catalogProducts.map((product) => product.category))]
  for (const name of categories) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    await connection.execute(
      'INSERT IGNORE INTO categories (name, slug) VALUES (?, ?)',
      [name, slug],
    )
  }
  for (const product of catalogProducts) {
    await connection.query<ResultSetHeader>(
      `INSERT INTO products
       (id, categoryId, name, price, priceLabel, badge, art, image, symbol, detail, sourceUrl)
       SELECT ?, id, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM categories WHERE name = ?
       ON DUPLICATE KEY UPDATE
         name = IF(products.managedBy = 'seed', VALUES(name), products.name),
         price = IF(products.managedBy = 'seed', VALUES(price), products.price),
         priceLabel = IF(products.managedBy = 'seed', VALUES(priceLabel), products.priceLabel),
         sourceUrl = IF(products.managedBy = 'seed', VALUES(sourceUrl), products.sourceUrl),
         -- Replace only the old shared placeholders, never an image chosen in the admin panel.
         image = IF(products.image IN ('/images/products/ebook-generic.svg', '/images/products/top-up-generic.svg'), VALUES(image), products.image)`,
      [
        product.id,
        product.name,
        product.price,
        product.priceLabel,
        product.badge ?? null,
        product.art,
        product.image,
        product.symbol,
        product.detail,
        product.sourceUrl ?? null,
        product.category,
      ],
    )
  }

  await connection.query(`
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      supplierId INT NOT NULL,
      reference VARCHAR(100) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'draft',
      currency CHAR(3) NOT NULL DEFAULT 'USD',
      exchangeRate DECIMAL(12, 4) NOT NULL DEFAULT 1,
      subtotal DECIMAL(14, 2) NOT NULL DEFAULT 0,
      total DECIMAL(14, 2) NOT NULL DEFAULT 0,
      paidAmount DECIMAL(14, 2) NOT NULL DEFAULT 0,
      notes VARCHAR(1000) NULL,
      orderedAt DATETIME NULL,
      receivedAt DATETIME NULL,
      createdBy INT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_purchase_supplier_status (supplierId, status),
      KEY idx_purchase_created (createdAt),
      CONSTRAINT fk_purchase_supplier FOREIGN KEY (supplierId) REFERENCES suppliers(id),
      CONSTRAINT fk_purchase_creator FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS purchase_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      purchaseId INT NOT NULL,
      productId VARCHAR(100) NOT NULL,
      quantity INT NOT NULL,
      unitCost DECIMAL(14, 2) NOT NULL,
      totalCost DECIMAL(14, 2) NOT NULL,
      receivedQuantity INT NOT NULL DEFAULT 0,
      KEY idx_purchase_items_purchase (purchaseId),
      KEY idx_purchase_items_product (productId),
      CONSTRAINT fk_purchase_item_purchase FOREIGN KEY (purchaseId) REFERENCES purchase_orders(id) ON DELETE CASCADE,
      CONSTRAINT fk_purchase_item_product FOREIGN KEY (productId) REFERENCES products(id)
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS purchase_payments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      purchaseId INT NOT NULL,
      amount DECIMAL(14, 2) NOT NULL,
      currency CHAR(3) NOT NULL,
      method VARCHAR(30) NOT NULL DEFAULT 'cash',
      reference VARCHAR(255) NULL,
      paidBy INT NULL,
      paidAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_purchase_payments_purchase (purchaseId, paidAt),
      CONSTRAINT fk_purchase_payment_purchase FOREIGN KEY (purchaseId) REFERENCES purchase_orders(id) ON DELETE CASCADE,
      CONSTRAINT fk_purchase_payment_actor FOREIGN KEY (paidBy) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      categoryId INT NOT NULL,
      amount DECIMAL(14, 2) NOT NULL,
      currency CHAR(3) NOT NULL DEFAULT 'USD',
      exchangeRate DECIMAL(12, 4) NOT NULL DEFAULT 1,
      description VARCHAR(1000) NOT NULL,
      expenseDate DATE NOT NULL,
      paymentMethod VARCHAR(30) NOT NULL DEFAULT 'cash',
      reference VARCHAR(255) NULL,
      createdBy INT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_expenses_date (expenseDate),
      KEY idx_expenses_category_date (categoryId, expenseDate),
      CONSTRAINT fk_expense_category FOREIGN KEY (categoryId) REFERENCES expense_categories(id),
      CONSTRAINT fk_expense_actor FOREIGN KEY (createdBy) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      userId INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(254) NOT NULL,
      itemCount INT NOT NULL DEFAULT 0,
      orderType VARCHAR(30) NOT NULL DEFAULT 'purchase',
      total DECIMAL(10, 2) NOT NULL DEFAULT 0,
      status VARCHAR(50) NOT NULL DEFAULT 'Awaiting payment',
      paymentReference VARCHAR(255) NULL,
      paymentQr TEXT NULL,
      paymentExpiresAt DATETIME NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_orders_user_created (userId, createdAt),
      KEY idx_orders_created (createdAt),
      CONSTRAINT fk_orders_user FOREIGN KEY (userId) REFERENCES users(id)
    ) ENGINE=InnoDB
  `)

  await ensureColumn(connection, 'orders', 'name', "VARCHAR(100) NOT NULL DEFAULT ''")
  await ensureColumn(connection, 'orders', 'email', "VARCHAR(254) NOT NULL DEFAULT ''")
  await ensureColumn(connection, 'orders', 'itemCount', 'INT NOT NULL DEFAULT 0')
  await ensureColumn(connection, 'orders', 'orderType', "VARCHAR(30) NOT NULL DEFAULT 'purchase'")
  await ensureColumn(connection, 'orders', 'paymentReference', 'VARCHAR(255) NULL')
  await ensureColumn(connection, 'orders', 'paymentQr', 'TEXT NULL')
  await ensureColumn(connection, 'orders', 'paymentExpiresAt', 'DATETIME NULL')

  await connection.query(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      orderId INT NOT NULL,
      productId VARCHAR(100) NOT NULL,
      productName VARCHAR(255) NOT NULL,
      unitPrice DECIMAL(10, 2) NOT NULL,
      playerId VARCHAR(100) NULL,
      KEY idx_order_items_order (orderId),
      CONSTRAINT fk_order_items_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      orderId INT NOT NULL,
      provider VARCHAR(50) NOT NULL,
      amount DECIMAL(10, 2) NOT NULL,
      currency CHAR(3) NOT NULL,
      reference VARCHAR(255) NULL,
      qrPayload TEXT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'Pending',
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_payment_transactions_order (orderId, createdAt),
      KEY idx_payment_transactions_status (status),
      CONSTRAINT fk_payment_transactions_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `)

  // Bakong KHQR: the md5 of each QR is what Bakong is queried with; the hash identifies the settled transfer.
  await ensureColumn(connection, 'orders', 'paymentMd5', 'CHAR(32) NULL')
  await ensureColumn(connection, 'orders', 'paymentDeeplink', 'VARCHAR(512) NULL')
  await ensureColumn(connection, 'orders', 'paidAt', 'DATETIME NULL')
  // Currency and amount of the current QR (the order total stays in USD).
  await ensureColumn(connection, 'orders', 'paymentCurrency', 'CHAR(3) NULL')
  await ensureColumn(connection, 'orders', 'paymentAmount', 'DECIMAL(14, 2) NULL')
  await ensureColumn(connection, 'payment_transactions', 'exchangeRate', 'DECIMAL(10, 2) NULL')

  // Multiple payment methods: khqr (Bakong), card (Stripe), telegram (Telegram Bot payments).
  await ensureColumn(connection, 'orders', 'paymentMethod', 'VARCHAR(20) NULL')
  await ensureIndex(connection, 'orders', 'idx_orders_status_created', 'KEY idx_orders_status_created (status, createdAt)')
  await ensureColumn(connection, 'payment_transactions', 'method', "VARCHAR(20) NOT NULL DEFAULT 'khqr'")
  // providerRef: our handle on the attempt (Stripe Checkout session ID, Telegram invoice payload).
  // providerTxnId: the provider's ID of the settled payment (Bakong hash, Stripe PaymentIntent, Telegram charge ID).
  await ensureColumn(connection, 'payment_transactions', 'providerRef', 'VARCHAR(255) NULL')
  await ensureColumn(connection, 'payment_transactions', 'providerTxnId', 'VARCHAR(255) NULL')
  await ensureColumn(connection, 'payment_transactions', 'failureReason', 'VARCHAR(255) NULL')
  await ensureIndex(connection, 'payment_transactions', 'uq_payment_transactions_provider_ref',
    'UNIQUE KEY uq_payment_transactions_provider_ref (provider, providerRef)')
  await ensureIndex(connection, 'payment_transactions', 'uq_payment_transactions_provider_txn',
    'UNIQUE KEY uq_payment_transactions_provider_txn (provider, providerTxnId)')

  // Audit log of everything that happens to an order: creation, payment attempts, status transitions.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS order_events (
      id INT AUTO_INCREMENT PRIMARY KEY,
      orderId INT NOT NULL,
      type VARCHAR(50) NOT NULL,
      fromStatus VARCHAR(50) NULL,
      toStatus VARCHAR(50) NULL,
      paymentMethod VARCHAR(20) NULL,
      amount DECIMAL(14, 2) NULL,
      currency CHAR(3) NULL,
      source VARCHAR(30) NOT NULL,
      actorUserId INT NULL,
      message VARCHAR(500) NULL,
      metadata JSON NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_order_events_order (orderId, createdAt),
      KEY idx_order_events_type (type, createdAt),
      CONSTRAINT fk_order_events_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE,
      CONSTRAINT fk_order_events_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS wallet_ledger (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      userId INT NOT NULL,
      amount DECIMAL(12, 2) NOT NULL,
      entryType VARCHAR(30) NOT NULL,
      description VARCHAR(255) NOT NULL,
      orderId INT NULL,
      actorUserId INT NULL,
      idempotencyKey VARCHAR(160) NOT NULL UNIQUE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_wallet_ledger_user_created (userId, createdAt),
      CONSTRAINT fk_wallet_ledger_user FOREIGN KEY (userId) REFERENCES users(id),
      CONSTRAINT fk_wallet_ledger_order FOREIGN KEY (orderId) REFERENCES orders(id),
      CONSTRAINT fk_wallet_ledger_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  await connection.query(`
    CREATE TABLE IF NOT EXISTS payment_refunds (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      orderId INT NOT NULL,
      provider VARCHAR(30) NOT NULL,
      providerRefundId VARCHAR(255) NOT NULL,
      amount DECIMAL(14, 2) NOT NULL,
      currency CHAR(3) NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_payment_refunds_provider_id (provider, providerRefundId),
      KEY idx_payment_refunds_order (orderId, createdAt),
      CONSTRAINT fk_payment_refunds_order FOREIGN KEY (orderId) REFERENCES orders(id)
    ) ENGINE=InnoDB
  `)

  // Outbox of alerts. Rows are written in the same transaction as the event, then delivered
  // (with retries) by the notification dispatcher, so an alert is never lost if Telegram is down.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      channel VARCHAR(30) NOT NULL,
      recipient VARCHAR(100) NOT NULL,
      eventId INT NULL,
      body TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'Pending',
      attempts INT NOT NULL DEFAULT 0,
      lastError VARCHAR(500) NULL,
      nextAttemptAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sentAt DATETIME NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_notifications_due (status, nextAttemptAt),
      CONSTRAINT fk_notifications_event FOREIGN KEY (eventId) REFERENCES order_events(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Incoming webhooks (Stripe, Telegram), deduplicated by the provider's event ID.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS webhook_events (
      id INT AUTO_INCREMENT PRIMARY KEY,
      provider VARCHAR(30) NOT NULL,
      eventId VARCHAR(255) NOT NULL,
      type VARCHAR(100) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'Received',
      error VARCHAR(500) NULL,
      receivedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      processedAt DATETIME NULL,
      UNIQUE KEY uq_webhook_events_provider_event (provider, eventId)
    ) ENGINE=InnoDB
  `)
  await ensureColumn(connection, 'payment_transactions', 'md5', 'CHAR(32) NULL')
  await ensureColumn(connection, 'payment_transactions', 'deeplink', 'VARCHAR(512) NULL')
  await ensureColumn(connection, 'payment_transactions', 'expiresAt', 'DATETIME NULL')
  await ensureColumn(connection, 'payment_transactions', 'bakongHash', 'VARCHAR(255) NULL')
  await ensureColumn(connection, 'payment_transactions', 'fromAccountId', 'VARCHAR(100) NULL')
  await ensureColumn(connection, 'payment_transactions', 'toAccountId', 'VARCHAR(100) NULL')
  await ensureColumn(connection, 'payment_transactions', 'paidAt', 'DATETIME NULL')
  await ensureColumn(connection, 'payment_transactions', 'lastCheckedAt', 'DATETIME NULL')
  await ensureIndex(connection, 'payment_transactions', 'uq_payment_transactions_hash',
    'UNIQUE KEY uq_payment_transactions_hash (bakongHash)')
  await ensureIndex(connection, 'payment_transactions', 'idx_payment_transactions_md5',
    'KEY idx_payment_transactions_md5 (md5)')
  await ensureIndex(connection, 'payment_transactions', 'idx_payment_transactions_open',
    'KEY idx_payment_transactions_open (status, expiresAt)')

  await connection.query(`
    CREATE TABLE IF NOT EXISTS digital_deliveries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      orderItemId INT NOT NULL UNIQUE,
      status VARCHAR(30) NOT NULL DEFAULT 'Pending',
      deliveryData TEXT NULL,
      deliveredAt TIMESTAMP NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_digital_deliveries_order_item FOREIGN KEY (orderItemId) REFERENCES order_items(id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `)
  // Who delivered the item (admin user) and an optional note shown to the customer.
  await ensureColumn(connection, 'digital_deliveries', 'deliveredBy', 'INT NULL')

  await connection.query(`
    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      userId INT NOT NULL,
      productId VARCHAR(100) NOT NULL,
      productName VARCHAR(255) NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY idx_user_product (userId, productId),
      KEY idx_wishlist_user_created (userId, createdAt),
      CONSTRAINT fk_wishlist_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `)

  await ensureColumn(connection, 'wishlist_items', 'productName', "VARCHAR(255) NOT NULL DEFAULT ''")

  await connection.query(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      userId INT NULL,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(254) NOT NULL,
      subject VARCHAR(150) NOT NULL,
      message TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'Open',
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_support_tickets_status_created (status, createdAt),
      KEY idx_support_tickets_user (userId),
      CONSTRAINT fk_support_tickets_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)
  // Tickets can reference an order; lastReplyAt orders the inbox by activity.
  await ensureColumn(connection, 'support_tickets', 'orderId', 'INT NULL')
  await ensureColumn(connection, 'support_tickets', 'lastReplyAt', 'DATETIME NULL')

  // Conversation on a ticket (the first message stays in support_tickets.message).
  await connection.query(`
    CREATE TABLE IF NOT EXISTS support_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticketId INT NOT NULL,
      userId INT NULL,
      isStaff BOOLEAN NOT NULL DEFAULT FALSE,
      body TEXT NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_support_messages_ticket (ticketId, createdAt),
      CONSTRAINT fk_support_messages_ticket FOREIGN KEY (ticketId) REFERENCES support_tickets(id) ON DELETE CASCADE,
      CONSTRAINT fk_support_messages_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Private staff notes on orders and customers (never shown to customers).
  await connection.query(`
    CREATE TABLE IF NOT EXISTS admin_notes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      entityType VARCHAR(20) NOT NULL,
      entityId VARCHAR(100) NOT NULL,
      authorId INT NULL,
      body TEXT NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_admin_notes_entity (entityType, entityId, createdAt),
      CONSTRAINT fk_admin_notes_author FOREIGN KEY (authorId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Bakong API requests used per Cambodian day, so the daily cap survives restarts.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS bakong_api_usage (
      day DATE PRIMARY KEY,
      requests INT NOT NULL DEFAULT 0,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `)

  // One row per Bakong API request: why it was sent and what came back. Explains the daily usage
  // in the admin panel and remembers that the batched lookup is refused, across restarts.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS bakong_api_requests (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      day DATE NOT NULL,
      kind VARCHAR(16) NOT NULL,
      endpoint VARCHAR(48) NOT NULL,
      qrCount INT NOT NULL DEFAULT 1,
      outcome VARCHAR(16) NOT NULL,
      httpStatus INT NULL,
      message VARCHAR(255) NULL,
      orderIds VARCHAR(255) NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_bakong_requests_day (day, id),
      KEY idx_bakong_requests_outcome (endpoint, outcome, createdAt)
    ) ENGINE=InnoDB
  `)

  // Store-wide switches edited in the admin panel (announcement banner, ordering pause).
  await connection.query(`
    CREATE TABLE IF NOT EXISTS store_settings (
      settingKey VARCHAR(64) PRIMARY KEY,
      value TEXT NOT NULL,
      updatedBy INT NULL,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_store_settings_user FOREIGN KEY (updatedBy) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Inventory. stockMode: 'unlimited' (not tracked), 'count' (a number the admin maintains) or
  // 'codes' (stock = available codes in product_codes, delivered automatically once paid).
  await ensureColumn(connection, 'products', 'stockMode', "VARCHAR(10) NOT NULL DEFAULT 'unlimited'")
  await ensureColumn(connection, 'products', 'stock', 'INT NOT NULL DEFAULT 0')
  await ensureColumn(connection, 'products', 'lowStockThreshold', 'INT NOT NULL DEFAULT 5')

  // Every stock change (restock, adjustment, sale, release) with who made it and why.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      productId VARCHAR(100) NOT NULL,
      delta INT NOT NULL,
      stockAfter INT NOT NULL,
      reason VARCHAR(20) NOT NULL,
      orderId INT NULL,
      actorUserId INT NULL,
      note VARCHAR(300) NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_stock_movements_product (productId, createdAt),
      KEY idx_stock_movements_order (orderId, productId),
      CONSTRAINT fk_stock_movements_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE,
      CONSTRAINT fk_stock_movements_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Pre-loaded codes / keys for auto-delivery. codeHash blocks duplicates per product.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS product_codes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      productId VARCHAR(100) NOT NULL,
      code TEXT NOT NULL,
      codeHash CHAR(64) NOT NULL,
      status VARCHAR(12) NOT NULL DEFAULT 'available',
      orderItemId INT NULL,
      addedBy INT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      usedAt DATETIME NULL,
      UNIQUE KEY uq_product_codes_hash (productId, codeHash),
      KEY idx_product_codes_available (productId, status, id),
      CONSTRAINT fk_product_codes_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE,
      CONSTRAINT fk_product_codes_item FOREIGN KEY (orderItemId) REFERENCES order_items(id) ON DELETE SET NULL,
      CONSTRAINT fk_product_codes_user FOREIGN KEY (addedBy) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `)

  // Create promotions table if it doesn't exist.
  await connection.query(promotionTableSql)
  // Promotions v2: automatic sales (no code) or coupon codes, scoped to the whole store,
  // categories or products. `targets` is a JSON array of category names or product ids.
  await ensureColumn(connection, 'promotions', 'name', "VARCHAR(100) NOT NULL DEFAULT ''")
  await ensureColumn(connection, 'promotions', 'kind', "VARCHAR(10) NOT NULL DEFAULT 'code'")
  await ensureColumn(connection, 'promotions', 'scope', "VARCHAR(10) NOT NULL DEFAULT 'all'")
  await ensureColumn(connection, 'promotions', 'targets', 'TEXT NULL')
  await ensureColumn(connection, 'promotions', 'maxUsesPerCustomer', 'INT NULL')
  // Automatic sales have no code.
  const [codeColumn] = await connection.execute<RowDataPacket[]>(
    `SELECT IS_NULLABLE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'promotions' AND COLUMN_NAME = 'code'`,
  )
  if (codeColumn[0]?.IS_NULLABLE === 'NO') await connection.query('ALTER TABLE promotions MODIFY code VARCHAR(50) NULL')

  // Discounts recorded on orders: subtotal before the cart discount, the discount, and the code used.
  await ensureColumn(connection, 'orders', 'subtotal', 'DECIMAL(10, 2) NULL')
  await ensureColumn(connection, 'orders', 'discountTotal', 'DECIMAL(10, 2) NOT NULL DEFAULT 0')
  await ensureColumn(connection, 'orders', 'promotionCode', 'VARCHAR(50) NULL')
  // Item price before an automatic sale (unitPrice is what the customer paid for the item).
  await ensureColumn(connection, 'order_items', 'listPrice', 'DECIMAL(10, 2) NULL')
  // The automatic sale that lowered unitPrice, if any (for promotion usage stats).
  await ensureColumn(connection, 'order_items', 'promotionId', 'VARCHAR(100) NULL')

  // One row per order that used a cart-level promotion; uses are counted from non-failed orders.
  await connection.query(`
    CREATE TABLE IF NOT EXISTS promotion_redemptions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      promotionId VARCHAR(100) NOT NULL,
      orderId INT NOT NULL,
      userId INT NOT NULL,
      amount DECIMAL(10, 2) NOT NULL,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_promotion_redemption (promotionId, orderId),
      KEY idx_promotion_redemption_user (promotionId, userId),
      CONSTRAINT fk_redemption_promotion FOREIGN KEY (promotionId) REFERENCES promotions(id) ON DELETE CASCADE,
      CONSTRAINT fk_redemption_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
    ) ENGINE=InnoDB
  `)
}

// Promotions/discounts managed from the admin panel.
export const promotionTableSql = `CREATE TABLE IF NOT EXISTS promotions (
  id VARCHAR(100) PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  type VARCHAR(20) NOT NULL DEFAULT 'percentage',
  value DECIMAL(10, 2) NOT NULL,
  minOrderAmount DECIMAL(10, 2) NULL,
  maxUses INT NULL,
  currentUses INT NOT NULL DEFAULT 0,
  isActive BOOLEAN NOT NULL DEFAULT TRUE,
  startsAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  endsAt TIMESTAMP NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB`
