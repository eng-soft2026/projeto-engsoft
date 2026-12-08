-- CreateTable
CREATE TABLE `payment` (
    `id` CHAR(36) NOT NULL,
    `reservation_id` CHAR(36) NOT NULL,
    `method` ENUM('CREDIT_CARD', 'DEBIT_CARD', 'PIX') NOT NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED') NOT NULL DEFAULT 'PENDING',
    `amount` DECIMAL(12, 2) NOT NULL,
    `installments` TINYINT UNSIGNED NOT NULL DEFAULT 1,
    `stripe_payment_intent_id` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payment_stripe_payment_intent_id_key`(`stripe_payment_intent_id`),
    INDEX `payment_reservation_id_idx`(`reservation_id`),
    INDEX `payment_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stripe_webhook_event` (
    `id` CHAR(36) NOT NULL,
    `stripe_event_id` VARCHAR(255) NOT NULL,
    `type` VARCHAR(100) NOT NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('RECEIVED', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'RECEIVED',
    `processed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stripe_webhook_event_stripe_event_id_key`(`stripe_event_id`),
    INDEX `stripe_webhook_event_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `payment` ADD CONSTRAINT `payment_reservation_id_fkey` FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `payment` ADD CONSTRAINT `payment_installments_check` CHECK (`installments` BETWEEN 1 AND 12);
ALTER TABLE `payment` ADD CONSTRAINT `payment_amount_check` CHECK (`amount` > 0);
