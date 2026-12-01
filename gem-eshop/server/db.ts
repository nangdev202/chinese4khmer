import mysql from 'mysql2/promise'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { env } from './config/env.js'
import { catalogProducts } from '../shared/catalog.js'

let pool: mysql.Pool | undefined

export async function getMySQLPool(): Promise<mysql.Pool> {
  if (pool) return pool

  const bootstrap = await mysql.createConnection({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
  })
  try {
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${env.MYSQL_DATABASE}\``)
  } finally {
    await bootstrap.end()
  }

  pool = mysql.createPool({
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true,
  })
  return pool
}

export async function checkDatabaseConnection() {
  const connection = await getMySQLPool()
  await connection.query('SELECT 1')
}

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

export async function ensureSchema() {
  const connection = await getMySQLPool()

  await connection.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(254) NOT NULL UNIQUE,
      passwordHash VARCHAR(255) NULL,
      telegramId VARCHAR(64) NULL UNIQUE,
      isAdmin BOOLEAN NOT NULL DEFAULT FALSE,
      createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `)

  await connection.query('ALTER TABLE users MODIFY COLUMN passwordHash VARCHAR(255) NULL')
  await ensureColumn(connection, 'users', 'telegramId', 'VARCHAR(64) NULL UNIQUE')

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
         name = VALUES(name),
         price = VALUES(price),
         priceLabel = VALUES(priceLabel),
         sourceUrl = VALUES(sourceUrl)`,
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
}

export async function closeDatabase() {
  const activePool = pool
  pool = undefined
  await activePool?.end()
}
