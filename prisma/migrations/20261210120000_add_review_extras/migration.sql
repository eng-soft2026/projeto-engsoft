-- CreateTable
CREATE TABLE `review_media` (
    `id` CHAR(36) NOT NULL,
    `review_id` CHAR(36) NOT NULL,
    `review_comment_id` CHAR(36) NULL,
    `type` ENUM('IMAGE', 'VIDEO') NOT NULL,
    `cloudinary_public_id` VARCHAR(255) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `format` VARCHAR(20) NOT NULL,
    `bytes` INTEGER UNSIGNED NOT NULL,
    `width` INTEGER UNSIGNED NULL,
    `height` INTEGER UNSIGNED NULL,
    `duration_seconds` DECIMAL(6, 2) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `review_media_cloudinary_public_id_key`(`cloudinary_public_id`),
    INDEX `review_media_review_id_idx`(`review_id`),
    INDEX `review_media_review_comment_id_idx`(`review_comment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review_comment` (
    `id` CHAR(36) NOT NULL,
    `review_id` CHAR(36) NOT NULL,
    `author_user_id` CHAR(36) NOT NULL,
    `type` ENUM('AUTHOR_COMMENT', 'MANAGER_REPLY') NOT NULL,
    `content` VARCHAR(2000) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `review_comment_review_id_created_at_idx`(`review_id`, `created_at`),
    INDEX `review_comment_author_user_id_idx`(`author_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review_report` (
    `id` CHAR(36) NOT NULL,
    `review_id` CHAR(36) NOT NULL,
    `reported_by_user_id` CHAR(36) NOT NULL,
    `reason` VARCHAR(1000) NOT NULL,
    `status` ENUM('PENDING', 'REVIEWED', 'ACCEPTED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `reviewed_by_user_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewed_at` DATETIME(3) NULL,

    INDEX `review_report_review_id_idx`(`review_id`),
    INDEX `review_report_status_created_at_idx`(`status`, `created_at`),
    INDEX `review_report_reported_by_user_id_idx`(`reported_by_user_id`),
    INDEX `review_report_reviewed_by_user_id_idx`(`reviewed_by_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `review_media` ADD CONSTRAINT `review_media_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `review`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_media` ADD CONSTRAINT `review_media_review_comment_id_fkey` FOREIGN KEY (`review_comment_id`) REFERENCES `review_comment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_comment` ADD CONSTRAINT `review_comment_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `review`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_comment` ADD CONSTRAINT `review_comment_author_user_id_fkey` FOREIGN KEY (`author_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_report` ADD CONSTRAINT `review_report_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `review`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_report` ADD CONSTRAINT `review_report_reported_by_user_id_fkey` FOREIGN KEY (`reported_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review_report` ADD CONSTRAINT `review_report_reviewed_by_user_id_fkey` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `review_media` ADD CONSTRAINT `review_media_bytes_check` CHECK (`bytes` > 0);
ALTER TABLE `review_media` ADD CONSTRAINT `review_media_dimensions_check` CHECK ((`width` IS NULL OR `width` > 0) AND (`height` IS NULL OR `height` > 0));
ALTER TABLE `review_media` ADD CONSTRAINT `review_media_duration_check` CHECK ((`type` = 'IMAGE' AND `duration_seconds` IS NULL) OR (`type` = 'VIDEO' AND `duration_seconds` > 0));
ALTER TABLE `review_report` ADD CONSTRAINT `review_report_review_state_check` CHECK ((`status` = 'PENDING' AND `reviewed_at` IS NULL) OR (`status` <> 'PENDING' AND `reviewed_at` IS NOT NULL));
