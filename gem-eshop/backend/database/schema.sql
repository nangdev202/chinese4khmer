-- GEMCambo E-commerce Database Schema
-- MySQL. The application creates and seeds these tables through npm run migrate.

CREATE DATABASE IF NOT EXISTS `gem_eshop` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `gem_eshop`;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  passwordHash VARCHAR(255) NULL,
  telegramId VARCHAR(64) NULL UNIQUE,
  isAdmin BOOLEAN NOT NULL DEFAULT FALSE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  slug VARCHAR(50) NOT NULL UNIQUE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  itemCount INT NOT NULL DEFAULT 0,
  total DECIMAL(10, 2) NOT NULL DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'Awaiting payment',
  paymentReference VARCHAR(255) NULL,
  paymentQr TEXT NULL,
  paymentExpiresAt DATETIME NULL,
  paymentMd5 CHAR(32) NULL,
  paymentDeeplink VARCHAR(512) NULL,
  paymentCurrency CHAR(3) NULL,          -- currency of the current QR (total is always USD)
  paymentAmount DECIMAL(14, 2) NULL,     -- amount of the current QR in paymentCurrency
  paymentMethod VARCHAR(20) NULL,        -- khqr | card | telegram (last method chosen)
  paidAt DATETIME NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_orders_user_created (userId, createdAt),
  KEY idx_orders_created (createdAt),
  KEY idx_orders_status_created (status, createdAt),
  CONSTRAINT fk_orders_user FOREIGN KEY (userId) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  orderId INT NOT NULL,
  productId VARCHAR(100) NOT NULL,
  productName VARCHAR(255) NOT NULL,
  unitPrice DECIMAL(10, 2) NOT NULL,
  playerId VARCHAR(100) NULL,
  KEY idx_order_items_order (orderId),
  CONSTRAINT fk_order_items_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  orderId INT NOT NULL,
  provider VARCHAR(50) NOT NULL,         -- Bakong | Stripe | Telegram
  method VARCHAR(20) NOT NULL DEFAULT 'khqr',
  amount DECIMAL(10, 2) NOT NULL,
  currency CHAR(3) NOT NULL,             -- USD, KHR, or XTR (Telegram Stars)
  exchangeRate DECIMAL(10, 2) NULL,      -- KHR per USD used for a KHR attempt
  reference VARCHAR(255) NULL,
  qrPayload TEXT NULL,
  md5 CHAR(32) NULL,
  deeplink VARCHAR(512) NULL,
  expiresAt DATETIME NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  bakongHash VARCHAR(255) NULL,
  fromAccountId VARCHAR(100) NULL,
  toAccountId VARCHAR(100) NULL,
  paidAt DATETIME NULL,
  lastCheckedAt DATETIME NULL,
  providerRef VARCHAR(255) NULL,         -- Stripe Checkout session ID / Telegram invoice payload
  providerTxnId VARCHAR(255) NULL,       -- Bakong hash / Stripe PaymentIntent / Telegram charge ID
  failureReason VARCHAR(255) NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_payment_transactions_order (orderId, createdAt),
  KEY idx_payment_transactions_status (status),
  UNIQUE KEY uq_payment_transactions_hash (bakongHash),
  KEY idx_payment_transactions_md5 (md5),
  KEY idx_payment_transactions_open (status, expiresAt),
  UNIQUE KEY uq_payment_transactions_provider_ref (provider, providerRef),
  UNIQUE KEY uq_payment_transactions_provider_txn (provider, providerTxnId),
  CONSTRAINT fk_payment_transactions_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Audit log: order created, payment started/paid/failed/expired/mismatch/refunded, status changes.
CREATE TABLE IF NOT EXISTS order_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  orderId INT NOT NULL,
  type VARCHAR(50) NOT NULL,
  fromStatus VARCHAR(50) NULL,
  toStatus VARCHAR(50) NULL,
  paymentMethod VARCHAR(20) NULL,
  amount DECIMAL(14, 2) NULL,
  currency CHAR(3) NULL,
  source VARCHAR(30) NOT NULL,           -- customer, admin, bakong, stripe, telegram, reconciler, system
  actorUserId INT NULL,
  message VARCHAR(500) NULL,
  metadata JSON NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_order_events_order (orderId, createdAt),
  KEY idx_order_events_type (type, createdAt),
  CONSTRAINT fk_order_events_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_events_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Alert outbox (written with the event, delivered with retries by the dispatcher).
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  channel VARCHAR(30) NOT NULL,          -- telegram
  recipient VARCHAR(100) NOT NULL,       -- chat ID
  eventId INT NULL,
  body TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending',   -- Pending | Sent | Failed
  attempts INT NOT NULL DEFAULT 0,
  lastError VARCHAR(500) NULL,
  nextAttemptAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sentAt DATETIME NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notifications_due (status, nextAttemptAt),
  CONSTRAINT fk_notifications_event FOREIGN KEY (eventId) REFERENCES order_events(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Incoming webhooks, deduplicated by the provider's event ID.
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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS digital_deliveries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  orderItemId INT NOT NULL UNIQUE,
  status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  deliveryData TEXT NULL,
  deliveredAt TIMESTAMP NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_digital_deliveries_order_item FOREIGN KEY (orderItemId) REFERENCES order_items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wishlist_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  productId VARCHAR(100) NOT NULL,
  productName VARCHAR(255) NOT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY idx_user_product (userId, productId),
  KEY idx_wishlist_user_created (userId, createdAt),
  CONSTRAINT fk_wishlist_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;
