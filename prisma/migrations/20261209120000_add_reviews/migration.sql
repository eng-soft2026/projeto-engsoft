-- CreateTable
CREATE TABLE `review` (
    `id` CHAR(36) NOT NULL,
    `reservation_room_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `overall_score` TINYINT UNSIGNED NOT NULL,
    `comment` VARCHAR(2000) NOT NULL,
    `is_hidden` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `review_reservation_room_id_key`(`reservation_room_id`),
    INDEX `review_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review_score` (
    `id` CHAR(36) NOT NULL,
    `review_id` CHAR(36) NOT NULL,
    `criterion` ENUM('CLEANLINESS', 'LOCATION', 'SERVICE', 'COMFORT', 'VALUE_FOR_MONEY') NOT NULL,
    `score` TINYINT UNSIGNED NOT NULL,

    UNIQUE INDEX `review_score_review_id_criterion_key`(`review_id`, `criterion`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `review` ADD CONSTRAINT `review_reservation_room_id_fkey` FOREIGN KEY (`reservation_room_id`) REFERENCES `reservation_room`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review` ADD CONSTRAINT `review_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_score` ADD CONSTRAINT `review_score_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `review`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `review` ADD CONSTRAINT `review_overall_score_check` CHECK (`overall_score` BETWEEN 1 AND 5);
ALTER TABLE `review_score` ADD CONSTRAINT `review_score_score_check` CHECK (`score` BETWEEN 1 AND 5);
