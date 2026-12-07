-- CreateTable
CREATE TABLE `daily_metric` (
    `id` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `scope_key` VARCHAR(120) NOT NULL,
    `hotel_id` CHAR(36) NULL,
    `unit_id` CHAR(36) NULL,
    `room_type_id` CHAR(36) NULL,
    `gross_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `net_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `platform_commission` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `service_fee_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `refunds_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `reservations_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `cancellations_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `no_show_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `completed_stays` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `occupancy_rate` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `daily_metric_hotel_id_date_idx`(`hotel_id`, `date`),
    INDEX `daily_metric_unit_id_idx`(`unit_id`),
    INDEX `daily_metric_room_type_id_idx`(`room_type_id`),
    UNIQUE INDEX `daily_metric_date_scope_key_key`(`date`, `scope_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_hotel_id_fkey` FOREIGN KEY (`hotel_id`) REFERENCES `hotel`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `hotel_unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_room_type_id_fkey` FOREIGN KEY (`room_type_id`) REFERENCES `room_type`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_amounts_check` CHECK (`gross_revenue` >= 0 AND `net_revenue` >= 0 AND `platform_commission` >= 0 AND `service_fee_revenue` >= 0 AND `refunds_amount` >= 0);
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_occupancy_rate_check` CHECK (`occupancy_rate` BETWEEN 0 AND 100);
ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_scope_check` CHECK (`hotel_id` IS NOT NULL OR (`unit_id` IS NULL AND `room_type_id` IS NULL));
