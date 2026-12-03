-- =====================================================================
-- Grocery Management System: reference schema (MySQL 8.0.16+ / MariaDB 10.4+)
--
-- REFERENCE COPY ONLY. Prisma owns the real schema:
--   server/prisma/schema.prisma
--   server/prisma/migrations/20261203084525_init/migration.sql
-- Create tables with `npm run db:deploy`, not by importing this file.
-- If you import it by hand, use an empty database created with:
--   CREATE DATABASE grocery_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- See docs/database-design.md for the design and the review notes.
-- =====================================================================

-- CreateTable
CREATE TABLE `stores` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `store_code` VARCHAR(30) NOT NULL,
    `store_name` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(150) NULL,
    `address` TEXT NULL,
    `base_currency_code` CHAR(3) NOT NULL DEFAULT 'KHR',
    `timezone` VARCHAR(60) NOT NULL DEFAULT 'Asia/Phnom_Penh',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stores_store_code_key`(`store_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `store_id` BIGINT UNSIGNED NOT NULL,
    `username` VARCHAR(60) NOT NULL,
    `email` VARCHAR(150) NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_login_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `uq_users_store_username`(`store_id`, `username`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `store_id` BIGINT UNSIGNED NOT NULL,
    `role_name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_roles_store_name`(`store_id`, `role_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `permission_key` VARCHAR(100) NOT NULL,
    `module_name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(255) NULL,

    UNIQUE INDEX `permissions_permission_key_key`(`permission_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_roles` (
    `user_id` BIGINT UNSIGNED NOT NULL,
    `role_id` BIGINT UNSIGNED NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_user_roles_role`(`role_id`),
    PRIMARY KEY (`user_id`, `role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permissions` (
    `role_id` BIGINT UNSIGNED NOT NULL,
    `permission_id` BIGINT UNSIGNED NOT NULL,

    INDEX `idx_role_permissions_permission`(`permission_id`),
    PRIMARY KEY (`role_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_sessions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `last_used_at` DATETIME(3) NULL,
    `ip_address` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_user_sessions_token_hash`(`token_hash`),
    INDEX `idx_user_sessions_user_expiry`(`user_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `currencies` (
    `currency_code` CHAR(3) NOT NULL,
    `currency_name` VARCHAR(60) NOT NULL,
    `symbol` VARCHAR(10) NOT NULL,
    `decimal_places` TINYINT UNSIGNED NOT NULL DEFAULT 2,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`currency_code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `exchange_rates` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `from_currency_code` CHAR(3) NOT NULL,
    `to_currency_code` CHAR(3) NOT NULL,
    `rate` DECIMAL(20, 8) NOT NULL,
    `effective_at` DATETIME(3) NOT NULL,
    `source` VARCHAR(80) NULL,
    `created_by` BIGINT UNSIGNED NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_exchange_pair_date`(`from_currency_code`, `to_currency_code`, `effective_at`),
    INDEX `idx_exchange_to`(`to_currency_code`),
    INDEX `idx_exchange_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `units` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `unit_name` VARCHAR(60) NOT NULL,
    `unit_symbol` VARCHAR(20) NOT NULL,
    `allows_decimal` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `uq_units_name`(`unit_name`),
    UNIQUE INDEX `uq_units_symbol`(`unit_symbol`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `parent_id` BIGINT UNSIGNED NULL,
    `category_name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `uq_category_name`(`category_name`),
    INDEX `idx_categories_parent`(`parent_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `brands` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `brand_name` VARCHAR(120) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `brands_brand_name_key`(`brand_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `category_id` BIGINT UNSIGNED NULL,
    `brand_id` BIGINT UNSIGNED NULL,
    `base_unit_id` BIGINT UNSIGNED NOT NULL,
    `sku` VARCHAR(60) NOT NULL,
    `product_name` VARCHAR(180) NOT NULL,
    `description` TEXT NULL,
    `tax_rate` DECIMAL(5, 4) NOT NULL DEFAULT 0,
    `reorder_level_base` DECIMAL(20, 6) NOT NULL DEFAULT 0,
    `track_expiry` BOOLEAN NOT NULL DEFAULT false,
    `allow_negative_stock` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `products_sku_key`(`sku`),
    INDEX `idx_products_name`(`product_name`),
    INDEX `idx_products_category`(`category_id`),
    INDEX `idx_products_brand`(`brand_id`),
    INDEX `idx_products_base_unit`(`base_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_units` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `unit_id` BIGINT UNSIGNED NOT NULL,
    `conversion_to_base` DECIMAL(20, 6) NOT NULL,
    `is_base_unit` BOOLEAN NOT NULL DEFAULT false,
    `can_purchase` BOOLEAN NOT NULL DEFAULT true,
    `can_sell` BOOLEAN NOT NULL DEFAULT true,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_product_units_unit`(`unit_id`),
    UNIQUE INDEX `uq_product_unit`(`product_id`, `unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_barcodes` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `barcode` VARCHAR(100) NOT NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `product_barcodes_barcode_key`(`barcode`),
    INDEX `idx_barcodes_product_unit`(`product_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_prices` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `price_type` ENUM('RETAIL', 'WHOLESALE') NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `unit_price` DECIMAL(20, 4) NOT NULL,
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_product_price_lookup`(`product_unit_id`, `price_type`, `currency_code`, `effective_from`),
    INDEX `idx_product_price_currency`(`currency_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customers` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `customer_code` VARCHAR(40) NOT NULL,
    `customer_name` VARCHAR(150) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(150) NULL,
    `address` TEXT NULL,
    `price_type` ENUM('RETAIL', 'WHOLESALE') NOT NULL DEFAULT 'RETAIL',
    `credit_limit_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `opening_balance_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customers_customer_code_key`(`customer_code`),
    INDEX `idx_customers_name`(`customer_name`),
    INDEX `idx_customers_phone`(`phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `suppliers` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `supplier_code` VARCHAR(40) NOT NULL,
    `supplier_name` VARCHAR(150) NOT NULL,
    `contact_person` VARCHAR(120) NULL,
    `phone` VARCHAR(30) NULL,
    `email` VARCHAR(150) NULL,
    `address` TEXT NULL,
    `opening_balance_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `suppliers_supplier_code_key`(`supplier_code`),
    INDEX `idx_suppliers_name`(`supplier_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouses` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `store_id` BIGINT UNSIGNED NOT NULL,
    `warehouse_code` VARCHAR(30) NOT NULL,
    `warehouse_name` VARCHAR(120) NOT NULL,
    `address` TEXT NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `uq_warehouse_store_code`(`store_id`, `warehouse_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_methods` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `method_code` VARCHAR(40) NOT NULL,
    `method_name` VARCHAR(80) NOT NULL,
    `cash_account_type` ENUM('CASH', 'BANK', 'DIGITAL_WALLET') NOT NULL DEFAULT 'CASH',
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `payment_methods_method_code_key`(`method_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_orders` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `purchase_no` VARCHAR(50) NOT NULL,
    `supplier_id` BIGINT UNSIGNED NOT NULL,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `order_date` DATETIME(3) NOT NULL,
    `expected_at` DATETIME(3) NULL,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `subtotal` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `discount_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `paid_amount_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `payment_status` ENUM('UNPAID', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'UNPAID',
    `status` ENUM('DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `notes` TEXT NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `purchase_orders_purchase_no_key`(`purchase_no`),
    INDEX `idx_purchase_supplier_date`(`supplier_id`, `order_date`),
    INDEX `idx_purchase_status_date`(`status`, `order_date`),
    INDEX `idx_purchase_warehouse`(`warehouse_id`),
    INDEX `idx_purchase_currency`(`currency_code`),
    INDEX `idx_purchase_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `purchase_order_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `quantity` DECIMAL(20, 6) NOT NULL,
    `conversion_to_base_snapshot` DECIMAL(20, 6) NOT NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `quantity_received_base` DECIMAL(20, 6) NOT NULL DEFAULT 0,
    `unit_cost` DECIMAL(20, 4) NOT NULL,
    `line_total` DECIMAL(20, 4) NOT NULL,

    INDEX `idx_purchase_items_order`(`purchase_order_id`),
    INDEX `idx_purchase_items_product`(`product_id`),
    INDEX `idx_purchase_items_unit`(`product_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `receipt_no` VARCHAR(50) NOT NULL,
    `purchase_order_id` BIGINT UNSIGNED NOT NULL,
    `received_at` DATETIME(3) NOT NULL,
    `received_by` BIGINT UNSIGNED NOT NULL,
    `notes` TEXT NULL,
    `status` ENUM('DRAFT', 'POSTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `goods_receipts_receipt_no_key`(`receipt_no`),
    INDEX `idx_receipts_purchase`(`purchase_order_id`),
    INDEX `idx_receipts_user`(`received_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `goods_receipt_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `goods_receipt_id` BIGINT UNSIGNED NOT NULL,
    `purchase_item_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `quantity_received` DECIMAL(20, 6) NOT NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL,
    `batch_no` VARCHAR(80) NULL,
    `expiry_date` DATE NULL,

    INDEX `idx_receipt_items_receipt`(`goods_receipt_id`),
    INDEX `idx_receipt_items_purchase_item`(`purchase_item_id`),
    INDEX `idx_receipt_items_product`(`product_id`),
    INDEX `idx_receipt_items_unit`(`product_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sale_no` VARCHAR(50) NOT NULL,
    `client_transaction_id` CHAR(36) NULL,
    `customer_id` BIGINT UNSIGNED NULL,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `device_id` BIGINT UNSIGNED NULL,
    `sale_type` ENUM('RETAIL', 'WHOLESALE') NOT NULL DEFAULT 'RETAIL',
    `sale_status` ENUM('DRAFT', 'COMPLETED', 'VOIDED', 'PARTIALLY_RETURNED', 'RETURNED') NOT NULL DEFAULT 'DRAFT',
    `sold_at` DATETIME(3) NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `usd_rate_snapshot` DECIMAL(20, 8) NULL,
    `subtotal` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `discount_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `paid_amount_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `change_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `refunded_amount_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `payment_status` ENUM('UNPAID', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'UNPAID',
    `notes` TEXT NULL,
    `cashier_id` BIGINT UNSIGNED NOT NULL,
    `voided_at` DATETIME(3) NULL,
    `voided_by` BIGINT UNSIGNED NULL,
    `void_reason` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sales_sale_no_key`(`sale_no`),
    UNIQUE INDEX `uq_sales_client_transaction`(`client_transaction_id`),
    INDEX `idx_sales_date_status`(`sold_at`, `sale_status`),
    INDEX `idx_sales_customer_date`(`customer_id`, `sold_at`),
    INDEX `idx_sales_cashier_date`(`cashier_id`, `sold_at`),
    INDEX `idx_sales_payment_status`(`payment_status`),
    INDEX `idx_sales_warehouse`(`warehouse_id`),
    INDEX `idx_sales_device`(`device_id`),
    INDEX `idx_sales_currency`(`currency_code`),
    INDEX `idx_sales_voided_by`(`voided_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sale_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sale_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `product_name_snapshot` VARCHAR(180) NOT NULL,
    `unit_symbol_snapshot` VARCHAR(20) NOT NULL,
    `quantity` DECIMAL(20, 6) NOT NULL,
    `conversion_to_base_snapshot` DECIMAL(20, 6) NOT NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `quantity_returned_base` DECIMAL(20, 6) NOT NULL DEFAULT 0,
    `unit_price` DECIMAL(20, 4) NOT NULL,
    `discount_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `line_total` DECIMAL(20, 4) NOT NULL,
    `unit_cost_khr_snapshot` DECIMAL(20, 4) NOT NULL,
    `cost_total_khr` DECIMAL(20, 2) NOT NULL,

    INDEX `idx_sale_items_sale`(`sale_id`),
    INDEX `idx_sale_items_product`(`product_id`),
    INDEX `idx_sale_items_unit`(`product_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sale_item_batches` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sale_item_id` BIGINT UNSIGNED NOT NULL,
    `batch_id` BIGINT UNSIGNED NOT NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL,

    INDEX `idx_sale_item_batches_item`(`sale_item_id`),
    INDEX `idx_sale_item_batches_batch`(`batch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sale_payments` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sale_id` BIGINT UNSIGNED NOT NULL,
    `payment_method_id` BIGINT UNSIGNED NOT NULL,
    `cash_account_id` BIGINT UNSIGNED NOT NULL,
    `amount` DECIMAL(20, 4) NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `amount_khr` DECIMAL(20, 2) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `paid_at` DATETIME(3) NOT NULL,
    `received_by` BIGINT UNSIGNED NOT NULL,
    `notes` VARCHAR(255) NULL,

    INDEX `idx_sale_payments_sale`(`sale_id`, `paid_at`),
    INDEX `idx_sale_payments_paid_at`(`paid_at`),
    INDEX `idx_sale_payments_method`(`payment_method_id`),
    INDEX `idx_sale_payments_account`(`cash_account_id`),
    INDEX `idx_sale_payments_currency`(`currency_code`),
    INDEX `idx_sale_payments_user`(`received_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_returns` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `return_no` VARCHAR(50) NOT NULL,
    `sale_id` BIGINT UNSIGNED NOT NULL,
    `returned_at` DATETIME(3) NOT NULL,
    `reason` VARCHAR(255) NULL,
    `status` ENUM('DRAFT', 'POSTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `refund_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `refund_currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `refund_amount_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `cash_account_id` BIGINT UNSIGNED NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sales_returns_return_no_key`(`return_no`),
    INDEX `idx_sales_returns_sale`(`sale_id`),
    INDEX `idx_sales_returns_date`(`returned_at`),
    INDEX `idx_sales_returns_currency`(`refund_currency_code`),
    INDEX `idx_sales_returns_account`(`cash_account_id`),
    INDEX `idx_sales_returns_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sales_return_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sales_return_id` BIGINT UNSIGNED NOT NULL,
    `sale_item_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `refund_amount` DECIMAL(20, 4) NOT NULL,
    `restock_condition` ENUM('SELLABLE', 'DAMAGED', 'EXPIRED', 'DISPOSED') NOT NULL,

    INDEX `idx_sales_return_items_return`(`sales_return_id`),
    INDEX `idx_sales_return_items_sale_item`(`sale_item_id`),
    INDEX `idx_sales_return_items_product`(`product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_payments` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `purchase_order_id` BIGINT UNSIGNED NOT NULL,
    `payment_method_id` BIGINT UNSIGNED NOT NULL,
    `cash_account_id` BIGINT UNSIGNED NOT NULL,
    `amount` DECIMAL(20, 4) NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `amount_khr` DECIMAL(20, 2) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `paid_at` DATETIME(3) NOT NULL,
    `paid_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_purchase_payments_order`(`purchase_order_id`, `paid_at`),
    INDEX `idx_purchase_payments_method`(`payment_method_id`),
    INDEX `idx_purchase_payments_account`(`cash_account_id`),
    INDEX `idx_purchase_payments_currency`(`currency_code`),
    INDEX `idx_purchase_payments_user`(`paid_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_returns` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `return_no` VARCHAR(50) NOT NULL,
    `purchase_order_id` BIGINT UNSIGNED NOT NULL,
    `returned_at` DATETIME(3) NOT NULL,
    `reason` VARCHAR(255) NULL,
    `status` ENUM('DRAFT', 'POSTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `total_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `purchase_returns_return_no_key`(`return_no`),
    INDEX `idx_purchase_returns_order`(`purchase_order_id`),
    INDEX `idx_purchase_returns_currency`(`currency_code`),
    INDEX `idx_purchase_returns_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_return_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `purchase_return_id` BIGINT UNSIGNED NOT NULL,
    `goods_receipt_item_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `batch_id` BIGINT UNSIGNED NULL,
    `quantity_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL,
    `line_total` DECIMAL(20, 4) NOT NULL,

    INDEX `idx_purchase_return_items_header`(`purchase_return_id`),
    INDEX `idx_purchase_return_items_receipt_item`(`goods_receipt_item_id`),
    INDEX `idx_purchase_return_items_product`(`product_id`),
    INDEX `idx_purchase_return_items_batch`(`batch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_stocks` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `quantity_on_hand_base` DECIMAL(20, 6) NOT NULL DEFAULT 0,
    `quantity_reserved_base` DECIMAL(20, 6) NOT NULL DEFAULT 0,
    `average_cost_khr` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_inventory_stocks_product`(`product_id`),
    UNIQUE INDEX `uq_inventory_warehouse_product`(`warehouse_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_batches` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `goods_receipt_item_id` BIGINT UNSIGNED NULL,
    `batch_no` VARCHAR(80) NULL,
    `expiry_date` DATE NULL,
    `received_at` DATETIME(3) NOT NULL,
    `quantity_received_base` DECIMAL(20, 6) NOT NULL,
    `quantity_remaining_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL,
    `batch_status` ENUM('ACTIVE', 'DEPLETED', 'EXPIRED', 'QUARANTINED') NOT NULL DEFAULT 'ACTIVE',

    INDEX `idx_batches_product_expiry`(`product_id`, `expiry_date`),
    INDEX `idx_batches_warehouse_product`(`warehouse_id`, `product_id`, `batch_status`),
    INDEX `idx_batches_expiry_status`(`expiry_date`, `batch_status`),
    INDEX `idx_batches_receipt_item`(`goods_receipt_item_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inventory_movements` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `batch_id` BIGINT UNSIGNED NULL,
    `movement_type` ENUM('OPENING', 'PURCHASE_IN', 'SALE_OUT', 'SALE_RETURN_IN', 'PURCHASE_RETURN_OUT', 'DAMAGE_OUT', 'EXPIRED_OUT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'TRANSFER_IN', 'TRANSFER_OUT') NOT NULL,
    `reference_type` VARCHAR(40) NULL,
    `reference_id` BIGINT UNSIGNED NULL,
    `quantity_delta_base` DECIMAL(20, 6) NOT NULL,
    `balance_after_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `movement_at` DATETIME(3) NOT NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `idempotency_key` VARCHAR(100) NULL,
    `notes` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_inventory_movement_idempotency`(`idempotency_key`),
    INDEX `idx_movements_product_date`(`product_id`, `movement_at`),
    INDEX `idx_movements_reference`(`reference_type`, `reference_id`),
    INDEX `idx_movements_type_date`(`movement_type`, `movement_at`),
    INDEX `idx_movements_warehouse`(`warehouse_id`),
    INDEX `idx_movements_batch`(`batch_id`),
    INDEX `idx_movements_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_adjustments` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `adjustment_no` VARCHAR(50) NOT NULL,
    `warehouse_id` BIGINT UNSIGNED NOT NULL,
    `adjustment_date` DATETIME(3) NOT NULL,
    `reason` ENUM('COUNT_CORRECTION', 'DAMAGED', 'EXPIRED', 'LOST', 'FOUND', 'OTHER') NOT NULL,
    `status` ENUM('DRAFT', 'POSTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `notes` TEXT NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `approved_by` BIGINT UNSIGNED NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_adjustments_adjustment_no_key`(`adjustment_no`),
    INDEX `idx_adjustments_date`(`adjustment_date`),
    INDEX `idx_adjustments_warehouse`(`warehouse_id`),
    INDEX `idx_adjustments_creator`(`created_by`),
    INDEX `idx_adjustments_approver`(`approved_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_adjustment_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `adjustment_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `batch_id` BIGINT UNSIGNED NULL,
    `quantity_delta_base` DECIMAL(20, 6) NOT NULL,
    `unit_cost_khr` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `notes` VARCHAR(255) NULL,

    INDEX `idx_adjustment_items_header`(`adjustment_id`),
    INDEX `idx_adjustment_items_product`(`product_id`),
    INDEX `idx_adjustment_items_batch`(`batch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `expense_categories` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `category_name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `expense_categories_category_name_key`(`category_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_accounts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `account_name` VARCHAR(100) NOT NULL,
    `account_type` ENUM('CASH', 'BANK', 'DIGITAL_WALLET') NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `uq_cash_accounts_name`(`account_name`),
    INDEX `idx_cash_accounts_type_currency`(`account_type`, `currency_code`),
    INDEX `idx_cash_accounts_currency`(`currency_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `expenses` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `expense_no` VARCHAR(50) NOT NULL,
    `expense_category_id` BIGINT UNSIGNED NOT NULL,
    `cash_account_id` BIGINT UNSIGNED NOT NULL,
    `expense_date` DATETIME(3) NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `amount` DECIMAL(20, 4) NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `exchange_rate_to_khr` DECIMAL(20, 8) NOT NULL,
    `amount_khr` DECIMAL(20, 2) NOT NULL,
    `payment_method_id` BIGINT UNSIGNED NOT NULL,
    `status` ENUM('POSTED', 'VOIDED') NOT NULL DEFAULT 'POSTED',
    `voided_at` DATETIME(3) NULL,
    `void_reason` VARCHAR(255) NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `expenses_expense_no_key`(`expense_no`),
    INDEX `idx_expenses_date`(`expense_date`),
    INDEX `idx_expenses_category`(`expense_category_id`),
    INDEX `idx_expenses_cash_account`(`cash_account_id`),
    INDEX `idx_expenses_currency`(`currency_code`),
    INDEX `idx_expenses_payment_method`(`payment_method_id`),
    INDEX `idx_expenses_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_transactions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `cash_account_id` BIGINT UNSIGNED NOT NULL,
    `transaction_type` ENUM('OPENING', 'SALE_PAYMENT', 'SALE_CHANGE', 'PURCHASE_PAYMENT', 'EXPENSE', 'CUSTOMER_REFUND', 'OTHER_IN', 'OTHER_OUT') NOT NULL,
    `direction` ENUM('IN', 'OUT') NOT NULL,
    `reference_type` VARCHAR(40) NULL,
    `reference_id` BIGINT UNSIGNED NULL,
    `amount` DECIMAL(20, 4) NOT NULL,
    `currency_code` CHAR(3) NOT NULL,
    `amount_khr` DECIMAL(20, 2) NOT NULL,
    `description` VARCHAR(255) NULL,
    `transaction_at` DATETIME(3) NOT NULL,
    `created_by` BIGINT UNSIGNED NOT NULL,
    `idempotency_key` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_cash_transaction_idempotency`(`idempotency_key`),
    INDEX `idx_cash_transactions_date`(`cash_account_id`, `transaction_at`),
    INDEX `idx_cash_transactions_at`(`transaction_at`),
    INDEX `idx_cash_transactions_reference`(`reference_type`, `reference_id`),
    INDEX `idx_cash_tx_currency`(`currency_code`),
    INDEX `idx_cash_tx_user`(`created_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `devices` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `device_uuid` CHAR(36) NOT NULL,
    `device_name` VARCHAR(120) NOT NULL,
    `device_type` ENUM('POS', 'ADMIN', 'SERVER') NOT NULL DEFAULT 'POS',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_seen_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `devices_device_uuid_key`(`device_uuid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_operations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `device_id` BIGINT UNSIGNED NOT NULL,
    `client_operation_id` CHAR(36) NOT NULL,
    `operation_type` VARCHAR(60) NOT NULL,
    `entity_type` VARCHAR(60) NOT NULL,
    `entity_client_id` CHAR(36) NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `sync_status` ENUM('RECEIVED', 'APPLIED', 'CONFLICT', 'REJECTED') NOT NULL DEFAULT 'RECEIVED',
    `server_entity_id` BIGINT UNSIGNED NULL,
    `conflict_message` TEXT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processed_at` DATETIME(3) NULL,

    INDEX `idx_sync_status_received`(`sync_status`, `received_at`),
    UNIQUE INDEX `uq_sync_device_operation`(`device_id`, `client_operation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NULL,
    `device_id` BIGINT UNSIGNED NULL,
    `action` VARCHAR(80) NOT NULL,
    `entity_type` VARCHAR(80) NOT NULL,
    `entity_id` BIGINT UNSIGNED NULL,
    `old_values` JSON NULL,
    `new_values` JSON NULL,
    `ip_address` VARCHAR(45) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_audit_entity`(`entity_type`, `entity_id`),
    INDEX `idx_audit_user_date`(`user_id`, `created_at`),
    INDEX `idx_audit_date`(`created_at`),
    INDEX `idx_audit_device`(`device_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `store_settings` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `store_id` BIGINT UNSIGNED NOT NULL,
    `setting_key` VARCHAR(100) NOT NULL,
    `setting_value` JSON NOT NULL,
    `updated_by` BIGINT UNSIGNED NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_store_settings_user`(`updated_by`),
    UNIQUE INDEX `uq_store_setting`(`store_id`, `setting_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `document_sequences` (
    `sequence_key` VARCHAR(40) NOT NULL,
    `last_value` INTEGER UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (`sequence_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `stores` ADD CONSTRAINT `stores_base_currency_code_fkey` FOREIGN KEY (`base_currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `roles` ADD CONSTRAINT `roles_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exchange_rates` ADD CONSTRAINT `exchange_rates_from_currency_code_fkey` FOREIGN KEY (`from_currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exchange_rates` ADD CONSTRAINT `exchange_rates_to_currency_code_fkey` FOREIGN KEY (`to_currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `exchange_rates` ADD CONSTRAINT `exchange_rates_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `categories` ADD CONSTRAINT `categories_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_brand_id_fkey` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_base_unit_id_fkey` FOREIGN KEY (`base_unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_units` ADD CONSTRAINT `product_units_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_barcodes` ADD CONSTRAINT `product_barcodes_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_prices` ADD CONSTRAINT `product_prices_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_prices` ADD CONSTRAINT `product_prices_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouses` ADD CONSTRAINT `warehouses_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipts` ADD CONSTRAINT `goods_receipts_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipts` ADD CONSTRAINT `goods_receipts_received_by_fkey` FOREIGN KEY (`received_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_goods_receipt_id_fkey` FOREIGN KEY (`goods_receipt_id`) REFERENCES `goods_receipts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_purchase_item_id_fkey` FOREIGN KEY (`purchase_item_id`) REFERENCES `purchase_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `goods_receipt_items_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_cashier_id_fkey` FOREIGN KEY (`cashier_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_voided_by_fkey` FOREIGN KEY (`voided_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_items` ADD CONSTRAINT `sale_items_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_item_batches` ADD CONSTRAINT `sale_item_batches_sale_item_id_fkey` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_item_batches` ADD CONSTRAINT `sale_item_batches_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_payment_method_id_fkey` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_cash_account_id_fkey` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_payments` ADD CONSTRAINT `sale_payments_received_by_fkey` FOREIGN KEY (`received_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_returns` ADD CONSTRAINT `sales_returns_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_returns` ADD CONSTRAINT `sales_returns_refund_currency_code_fkey` FOREIGN KEY (`refund_currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_returns` ADD CONSTRAINT `sales_returns_cash_account_id_fkey` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_returns` ADD CONSTRAINT `sales_returns_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_return_items` ADD CONSTRAINT `sales_return_items_sales_return_id_fkey` FOREIGN KEY (`sales_return_id`) REFERENCES `sales_returns`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_return_items` ADD CONSTRAINT `sales_return_items_sale_item_id_fkey` FOREIGN KEY (`sale_item_id`) REFERENCES `sale_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sales_return_items` ADD CONSTRAINT `sales_return_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_payments` ADD CONSTRAINT `purchase_payments_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_payments` ADD CONSTRAINT `purchase_payments_payment_method_id_fkey` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_payments` ADD CONSTRAINT `purchase_payments_cash_account_id_fkey` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_payments` ADD CONSTRAINT `purchase_payments_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_payments` ADD CONSTRAINT `purchase_payments_paid_by_fkey` FOREIGN KEY (`paid_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_returns` ADD CONSTRAINT `purchase_returns_purchase_order_id_fkey` FOREIGN KEY (`purchase_order_id`) REFERENCES `purchase_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_returns` ADD CONSTRAINT `purchase_returns_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_returns` ADD CONSTRAINT `purchase_returns_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_return_items` ADD CONSTRAINT `purchase_return_items_purchase_return_id_fkey` FOREIGN KEY (`purchase_return_id`) REFERENCES `purchase_returns`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_return_items` ADD CONSTRAINT `purchase_return_items_goods_receipt_item_id_fkey` FOREIGN KEY (`goods_receipt_item_id`) REFERENCES `goods_receipt_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_return_items` ADD CONSTRAINT `purchase_return_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_return_items` ADD CONSTRAINT `purchase_return_items_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_stocks` ADD CONSTRAINT `inventory_stocks_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_stocks` ADD CONSTRAINT `inventory_stocks_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_batches` ADD CONSTRAINT `stock_batches_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_batches` ADD CONSTRAINT `stock_batches_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_batches` ADD CONSTRAINT `stock_batches_goods_receipt_item_id_fkey` FOREIGN KEY (`goods_receipt_item_id`) REFERENCES `goods_receipt_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustments` ADD CONSTRAINT `stock_adjustments_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustments` ADD CONSTRAINT `stock_adjustments_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustments` ADD CONSTRAINT `stock_adjustments_approved_by_fkey` FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustment_items` ADD CONSTRAINT `stock_adjustment_items_adjustment_id_fkey` FOREIGN KEY (`adjustment_id`) REFERENCES `stock_adjustments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustment_items` ADD CONSTRAINT `stock_adjustment_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustment_items` ADD CONSTRAINT `stock_adjustment_items_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_accounts` ADD CONSTRAINT `cash_accounts_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_expense_category_id_fkey` FOREIGN KEY (`expense_category_id`) REFERENCES `expense_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_cash_account_id_fkey` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_payment_method_id_fkey` FOREIGN KEY (`payment_method_id`) REFERENCES `payment_methods`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transactions` ADD CONSTRAINT `cash_transactions_cash_account_id_fkey` FOREIGN KEY (`cash_account_id`) REFERENCES `cash_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transactions` ADD CONSTRAINT `cash_transactions_currency_code_fkey` FOREIGN KEY (`currency_code`) REFERENCES `currencies`(`currency_code`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transactions` ADD CONSTRAINT `cash_transactions_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sync_operations` ADD CONSTRAINT `sync_operations_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `store_settings` ADD CONSTRAINT `store_settings_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `store_settings` ADD CONSTRAINT `store_settings_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- =========================================================
-- CHECK constraints (enforced by MySQL 8.0.16+ and MariaDB 10.2+; Prisma cannot express these)
-- =========================================================
ALTER TABLE `exchange_rates` ADD CONSTRAINT `chk_exchange_rate_positive` CHECK (`rate` > 0);
ALTER TABLE `products` ADD CONSTRAINT `chk_product_tax_rate` CHECK (`tax_rate` >= 0 AND `tax_rate` < 1);
ALTER TABLE `products` ADD CONSTRAINT `chk_product_reorder_level` CHECK (`reorder_level_base` >= 0);
ALTER TABLE `product_units` ADD CONSTRAINT `chk_conversion_positive` CHECK (`conversion_to_base` > 0);
ALTER TABLE `product_units` ADD CONSTRAINT `chk_base_unit_conversion` CHECK (`is_base_unit` = 0 OR `conversion_to_base` = 1);
ALTER TABLE `product_prices` ADD CONSTRAINT `chk_product_price_nonnegative` CHECK (`unit_price` >= 0);
ALTER TABLE `product_prices` ADD CONSTRAINT `chk_product_price_period` CHECK (`effective_to` IS NULL OR `effective_to` >= `effective_from`);
ALTER TABLE `customers` ADD CONSTRAINT `chk_customer_credit_limit` CHECK (`credit_limit_khr` >= 0);
ALTER TABLE `purchase_orders` ADD CONSTRAINT `chk_purchase_exchange` CHECK (`exchange_rate_to_khr` > 0);
ALTER TABLE `purchase_orders` ADD CONSTRAINT `chk_purchase_amounts` CHECK (`subtotal` >= 0 AND `discount_amount` >= 0 AND `tax_amount` >= 0 AND `total_amount` >= 0 AND `paid_amount_khr` >= 0);
ALTER TABLE `purchase_items` ADD CONSTRAINT `chk_purchase_item_qty` CHECK (`quantity` > 0 AND `quantity_base` > 0 AND `quantity_received_base` >= 0 AND `unit_cost` >= 0);
ALTER TABLE `goods_receipt_items` ADD CONSTRAINT `chk_receipt_qty` CHECK (`quantity_received` > 0 AND `quantity_base` > 0 AND `unit_cost_khr` >= 0);
ALTER TABLE `sales` ADD CONSTRAINT `chk_sales_exchange` CHECK (`exchange_rate_to_khr` > 0);
ALTER TABLE `sales` ADD CONSTRAINT `chk_sales_amounts` CHECK (`subtotal` >= 0 AND `discount_amount` >= 0 AND `tax_amount` >= 0 AND `total_amount` >= 0 AND `paid_amount_khr` >= 0 AND `change_khr` >= 0 AND `refunded_amount_khr` >= 0);
ALTER TABLE `sale_items` ADD CONSTRAINT `chk_sale_item_qty` CHECK (`quantity` > 0 AND `quantity_base` > 0 AND `quantity_returned_base` >= 0 AND `quantity_returned_base` <= `quantity_base` AND `unit_price` >= 0 AND `discount_amount` >= 0);
ALTER TABLE `sale_item_batches` ADD CONSTRAINT `chk_sale_item_batch_qty` CHECK (`quantity_base` > 0);
ALTER TABLE `sale_payments` ADD CONSTRAINT `chk_sale_payment_amount` CHECK (`amount` > 0 AND `exchange_rate_to_khr` > 0);
ALTER TABLE `sales_returns` ADD CONSTRAINT `chk_sales_return_amount` CHECK (`refund_amount` >= 0 AND `exchange_rate_to_khr` > 0);
ALTER TABLE `sales_return_items` ADD CONSTRAINT `chk_sales_return_qty` CHECK (`quantity_base` > 0 AND `refund_amount` >= 0);
ALTER TABLE `purchase_payments` ADD CONSTRAINT `chk_purchase_payment_amount` CHECK (`amount` > 0 AND `exchange_rate_to_khr` > 0);
ALTER TABLE `purchase_returns` ADD CONSTRAINT `chk_purchase_return_amount` CHECK (`total_amount` >= 0 AND `exchange_rate_to_khr` > 0);
ALTER TABLE `purchase_return_items` ADD CONSTRAINT `chk_purchase_return_qty` CHECK (`quantity_base` > 0);
ALTER TABLE `inventory_stocks` ADD CONSTRAINT `chk_stock_nonnegative_reserved` CHECK (`quantity_reserved_base` >= 0 AND `average_cost_khr` >= 0);
ALTER TABLE `stock_batches` ADD CONSTRAINT `chk_batch_qty` CHECK (`quantity_received_base` >= 0 AND `quantity_remaining_base` >= 0 AND `quantity_remaining_base` <= `quantity_received_base`);
ALTER TABLE `inventory_movements` ADD CONSTRAINT `chk_movement_nonzero` CHECK (`quantity_delta_base` <> 0);
-- Direction must match the movement type (an *_IN can never remove stock).
ALTER TABLE `inventory_movements` ADD CONSTRAINT `chk_movement_direction` CHECK (
  (`movement_type` IN ('OPENING','PURCHASE_IN','SALE_RETURN_IN','ADJUSTMENT_IN','TRANSFER_IN') AND `quantity_delta_base` > 0)
  OR (`movement_type` IN ('SALE_OUT','PURCHASE_RETURN_OUT','DAMAGE_OUT','EXPIRED_OUT','ADJUSTMENT_OUT','TRANSFER_OUT') AND `quantity_delta_base` < 0)
);
ALTER TABLE `stock_adjustment_items` ADD CONSTRAINT `chk_adjustment_delta` CHECK (`quantity_delta_base` <> 0);
ALTER TABLE `expenses` ADD CONSTRAINT `chk_expense_amount` CHECK (`amount` > 0 AND `exchange_rate_to_khr` > 0);
ALTER TABLE `cash_transactions` ADD CONSTRAINT `chk_cash_amount` CHECK (`amount` > 0);


-- =====================================================================
-- Migration 20261204000000_cash_shifts
-- =====================================================================

-- AlterTable
ALTER TABLE `sales` ADD COLUMN `shift_id` BIGINT UNSIGNED NULL;

-- AlterTable
ALTER TABLE `cash_transactions` ADD COLUMN `shift_id` BIGINT UNSIGNED NULL;

-- CreateTable
CREATE TABLE `cash_shifts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `shift_no` VARCHAR(50) NOT NULL,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `device_id` BIGINT UNSIGNED NULL,
    `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `opened_at` DATETIME(3) NOT NULL,
    `closed_at` DATETIME(3) NULL,
    `closed_by` BIGINT UNSIGNED NULL,
    `opening_float_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `opening_float_usd` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `expected_khr` DECIMAL(20, 2) NULL,
    `expected_usd` DECIMAL(20, 4) NULL,
    `counted_khr` DECIMAL(20, 2) NULL,
    `counted_usd` DECIMAL(20, 4) NULL,
    `difference_khr` DECIMAL(20, 2) NULL,
    `opening_notes` VARCHAR(255) NULL,
    `closing_notes` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cash_shifts_shift_no_key`(`shift_no`),
    INDEX `idx_shifts_user_status`(`user_id`, `status`),
    INDEX `idx_shifts_opened`(`opened_at`),
    INDEX `idx_shifts_device`(`device_id`),
    INDEX `idx_shifts_closed_by`(`closed_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `idx_sales_shift` ON `sales`(`shift_id`);

-- CreateIndex
CREATE INDEX `idx_cash_tx_shift` ON `cash_transactions`(`shift_id`);

-- AddForeignKey
ALTER TABLE `sales` ADD CONSTRAINT `sales_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `cash_shifts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transactions` ADD CONSTRAINT `cash_transactions_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `cash_shifts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_shifts` ADD CONSTRAINT `cash_shifts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_shifts` ADD CONSTRAINT `cash_shifts_closed_by_fkey` FOREIGN KEY (`closed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_shifts` ADD CONSTRAINT `cash_shifts_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- CHECK constraints (Prisma cannot express these)
ALTER TABLE `cash_shifts` ADD CONSTRAINT `chk_shift_amounts` CHECK (`opening_float_khr` >= 0 AND `opening_float_usd` >= 0 AND (`counted_khr` IS NULL OR `counted_khr` >= 0) AND (`counted_usd` IS NULL OR `counted_usd` >= 0));
ALTER TABLE `cash_shifts` ADD CONSTRAINT `chk_shift_closed` CHECK ((`status` = 'OPEN' AND `closed_at` IS NULL) OR (`status` = 'CLOSED' AND `closed_at` IS NOT NULL));
