-- CreateTable
CREATE TABLE `promotion` (
    `id` CHAR(36) NOT NULL,
    `created_by_user_id` CHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `discount_type` ENUM('PERCENTAGE', 'FIXED_AMOUNT') NOT NULL,
    `discount_value` DECIMAL(12, 2) NOT NULL,
    `valid_from` DATE NOT NULL,
    `valid_until` DATE NOT NULL,
    `stay_from` DATE NOT NULL,
    `stay_until` DATE NOT NULL,
    `minimum_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    `minimum_subtotal_amount` DECIMAL(12, 2) NULL,
    `usage_limit` INTEGER UNSIGNED NULL,
    `usage_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `promotion_created_by_user_id_idx`(`created_by_user_id`),
    INDEX `promotion_is_active_valid_from_valid_until_idx`(`is_active`, `valid_from`, `valid_until`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_hotel` (
    `promotion_id` CHAR(36) NOT NULL,
    `hotel_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `promotion_hotel_hotel_id_idx`(`hotel_id`),
    PRIMARY KEY (`promotion_id`, `hotel_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_unit` (
    `promotion_id` CHAR(36) NOT NULL,
    `unit_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `promotion_unit_unit_id_idx`(`unit_id`),
    PRIMARY KEY (`promotion_id`, `unit_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_room_type` (
    `promotion_id` CHAR(36) NOT NULL,
    `room_type_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `promotion_room_type_room_type_id_idx`(`room_type_id`),
    PRIMARY KEY (`promotion_id`, `room_type_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_room` (
    `promotion_id` CHAR(36) NOT NULL,
    `room_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `promotion_room_room_id_idx`(`room_id`),
    PRIMARY KEY (`promotion_id`, `room_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_created_by_user_id_fkey` FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_hotel` ADD CONSTRAINT `promotion_hotel_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_hotel` ADD CONSTRAINT `promotion_hotel_hotel_id_fkey` FOREIGN KEY (`hotel_id`) REFERENCES `hotel`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_unit` ADD CONSTRAINT `promotion_unit_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_unit` ADD CONSTRAINT `promotion_unit_unit_id_fkey` FOREIGN KEY (`unit_id`) REFERENCES `hotel_unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_room_type` ADD CONSTRAINT `promotion_room_type_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_room_type` ADD CONSTRAINT `promotion_room_type_room_type_id_fkey` FOREIGN KEY (`room_type_id`) REFERENCES `room_type`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_room` ADD CONSTRAINT `promotion_room_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_room` ADD CONSTRAINT `promotion_room_room_id_fkey` FOREIGN KEY (`room_id`) REFERENCES `room`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_discount_value_check` CHECK ((`discount_type` = 'PERCENTAGE' AND `discount_value` BETWEEN 1 AND 70) OR (`discount_type` = 'FIXED_AMOUNT' AND `discount_value` >= 1.00));
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_valid_period_check` CHECK (`valid_until` >= `valid_from`);
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_stay_period_check` CHECK (`stay_until` >= `stay_from`);
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_minimum_nights_check` CHECK (`minimum_nights` >= 1);
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_minimum_subtotal_check` CHECK (`minimum_subtotal_amount` IS NULL OR `minimum_subtotal_amount` > 0);
ALTER TABLE `promotion` ADD CONSTRAINT `promotion_usage_check` CHECK (`usage_limit` IS NULL OR (`usage_limit` >= 1 AND `usage_count` <= `usage_limit`));
