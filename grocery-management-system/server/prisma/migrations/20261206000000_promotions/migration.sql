-- AlterTable
ALTER TABLE `online_order_items` ADD COLUMN `discount` DECIMAL(20, 4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `online_orders` ADD COLUMN `applied_promotions` JSON NULL,
    ADD COLUMN `coupon_code` VARCHAR(40) NULL,
    ADD COLUMN `order_discount` DECIMAL(20, 2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `promotions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(30) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NULL,
    `promo_type` ENUM('PERCENT_OFF', 'AMOUNT_OFF', 'FIXED_PRICE', 'BUY_X_GET_Y', 'ORDER_PERCENT', 'ORDER_AMOUNT') NOT NULL,
    `scope` ENUM('ALL', 'CATEGORY', 'PRODUCT', 'BRAND') NOT NULL DEFAULT 'ALL',
    `value` DECIMAL(20, 4) NOT NULL DEFAULT 0,
    `buy_quantity` DECIMAL(20, 3) NULL,
    `get_quantity` DECIMAL(20, 3) NULL,
    `min_quantity` DECIMAL(20, 3) NULL,
    `min_subtotal_khr` DECIMAL(20, 2) NULL,
    `max_discount_khr` DECIMAL(20, 2) NULL,
    `coupon_code` VARCHAR(40) NULL,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `days_of_week` VARCHAR(20) NULL,
    `start_time` CHAR(5) NULL,
    `end_time` CHAR(5) NULL,
    `applies_in_store` BOOLEAN NOT NULL DEFAULT true,
    `applies_online` BOOLEAN NOT NULL DEFAULT true,
    `customer_type` ENUM('ALL', 'RETAIL', 'WHOLESALE', 'REGISTERED') NOT NULL DEFAULT 'ALL',
    `usage_limit` INTEGER UNSIGNED NULL,
    `per_customer_limit` INTEGER UNSIGNED NULL,
    `stackable` BOOLEAN NOT NULL DEFAULT false,
    `priority` INTEGER NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by` BIGINT UNSIGNED NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `uq_promotions_code`(`code`),
    UNIQUE INDEX `uq_promotions_coupon`(`coupon_code`),
    INDEX `idx_promotions_live`(`is_active`, `starts_at`, `ends_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_targets` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `promotion_id` BIGINT UNSIGNED NOT NULL,
    `product_id` BIGINT UNSIGNED NULL,
    `category_id` BIGINT UNSIGNED NULL,
    `brand_id` BIGINT UNSIGNED NULL,

    INDEX `idx_promotion_targets_promotion`(`promotion_id`),
    INDEX `idx_promotion_targets_product`(`product_id`),
    INDEX `idx_promotion_targets_category`(`category_id`),
    INDEX `idx_promotion_targets_brand`(`brand_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sale_promotions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sale_id` BIGINT UNSIGNED NOT NULL,
    `promotion_id` BIGINT UNSIGNED NOT NULL,
    `coupon_code` VARCHAR(40) NULL,
    `discount_khr` DECIMAL(20, 2) NOT NULL,

    INDEX `idx_sale_promotions_promotion`(`promotion_id`),
    UNIQUE INDEX `uq_sale_promotions`(`sale_id`, `promotion_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `promotions` ADD CONSTRAINT `promotions_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_targets` ADD CONSTRAINT `promotion_targets_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_targets` ADD CONSTRAINT `promotion_targets_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_targets` ADD CONSTRAINT `promotion_targets_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_targets` ADD CONSTRAINT `promotion_targets_brand_id_fkey` FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_promotions` ADD CONSTRAINT `sale_promotions_sale_id_fkey` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sale_promotions` ADD CONSTRAINT `sale_promotions_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


-- Permission for managing promotions; granted to the built-in Admin and Manager roles.
INSERT IGNORE INTO `permissions` (`permission_key`, `module_name`, `description`)
VALUES ('promotions.manage', 'promotions', 'Create and change promotions and coupon codes');

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.`id`, p.`id` FROM `roles` r JOIN `permissions` p ON p.`permission_key` = 'promotions.manage'
WHERE r.`role_name` IN ('Admin', 'Manager');
