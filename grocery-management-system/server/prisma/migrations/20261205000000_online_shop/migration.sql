-- CreateTable
CREATE TABLE `customer_accounts` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `customer_id` BIGINT UNSIGNED NOT NULL,
    `login_phone` VARCHAR(30) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_login_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    UNIQUE INDEX `uq_customer_accounts_customer`(`customer_id`),
    UNIQUE INDEX `uq_customer_accounts_phone`(`login_phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `customer_sessions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `account_id` BIGINT UNSIGNED NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `last_used_at` DATETIME(3) NULL,
    `ip_address` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `uq_customer_sessions_token_hash`(`token_hash`),
    INDEX `idx_customer_sessions_account_expiry`(`account_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `online_orders` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_no` VARCHAR(50) NOT NULL,
    `client_order_id` CHAR(36) NULL,
    `customer_id` BIGINT UNSIGNED NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `fulfilment` ENUM('PICKUP', 'DELIVERY') NOT NULL,
    `payment_preference` ENUM('CASH', 'TRANSFER', 'ACCOUNT') NOT NULL,
    `sale_type` ENUM('RETAIL', 'WHOLESALE') NOT NULL DEFAULT 'RETAIL',
    `contact_name` VARCHAR(150) NOT NULL,
    `contact_phone` VARCHAR(30) NOT NULL,
    `delivery_address` TEXT NULL,
    `preferred_time` VARCHAR(100) NULL,
    `notes` TEXT NULL,
    `subtotal` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `discount_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `tax_amount` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `total_khr` DECIMAL(20, 2) NOT NULL DEFAULT 0,
    `sale_id` BIGINT UNSIGNED NULL,
    `handled_by` BIGINT UNSIGNED NULL,
    `cancel_reason` VARCHAR(255) NULL,
    `cancelled_by_customer` BOOLEAN NOT NULL DEFAULT false,
    `placed_at` DATETIME(3) NOT NULL,
    `confirmed_at` DATETIME(3) NULL,
    `ready_at` DATETIME(3) NULL,
    `dispatched_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    UNIQUE INDEX `online_orders_order_no_key`(`order_no`),
    UNIQUE INDEX `uq_online_orders_client`(`client_order_id`),
    UNIQUE INDEX `uq_online_orders_sale`(`sale_id`),
    INDEX `idx_online_orders_status`(`status`, `placed_at`),
    INDEX `idx_online_orders_customer`(`customer_id`, `placed_at`),
    INDEX `idx_online_orders_handler`(`handled_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateTable
CREATE TABLE `online_order_items` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NOT NULL,
    `product_unit_id` BIGINT UNSIGNED NOT NULL,
    `product_name_snapshot` VARCHAR(180) NOT NULL,
    `unit_symbol_snapshot` VARCHAR(20) NOT NULL,
    `quantity` DECIMAL(20, 4) NOT NULL,
    `conversion_to_base_snapshot` DECIMAL(20, 6) NOT NULL,
    `unit_price` DECIMAL(20, 4) NOT NULL,
    `line_total` DECIMAL(20, 4) NOT NULL,
    INDEX `idx_online_order_items_order`(`order_id`),
    INDEX `idx_online_order_items_product`(`product_id`),
    INDEX `idx_online_order_items_unit`(`product_unit_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- AddForeignKey
ALTER TABLE `customer_accounts` ADD CONSTRAINT `customer_accounts_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `customer_sessions` ADD CONSTRAINT `customer_sessions_account_id_fkey` FOREIGN KEY (`account_id`) REFERENCES `customer_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_orders` ADD CONSTRAINT `online_orders_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_orders` ADD CONSTRAINT `online_orders_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_orders` ADD CONSTRAINT `online_orders_handled_by_fkey` FOREIGN KEY (`handled_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_order_items` ADD CONSTRAINT `online_order_items_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `online_orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_order_items` ADD CONSTRAINT `online_order_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE `online_order_items` ADD CONSTRAINT `online_order_items_product_unit_id_fkey` FOREIGN KEY (`product_unit_id`) REFERENCES `product_units`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permission for handling online orders; granted to the built-in Admin and Manager roles.
INSERT IGNORE INTO `permissions` (`permission_key`, `module_name`, `description`)
VALUES ('online_orders.manage', 'online_orders', 'Handle online shop orders and customers'' online access');

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id` FROM `roles` r JOIN `permissions` p ON p.`permission_key` = 'online_orders.manage'
WHERE r.`role_name` IN ('Admin', 'Manager');
