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
