-- AlterTable
ALTER TABLE `reservation_room` ADD COLUMN `cancellation_reason` VARCHAR(1000) NULL,
    ADD COLUMN `cancelled_at` DATETIME(3) NULL,
    ADD COLUMN `cancelled_by_user_id` CHAR(36) NULL;

-- CreateIndex
CREATE INDEX `reservation_room_cancelled_by_user_id_idx` ON `reservation_room`(`cancelled_by_user_id`);

-- AddForeignKey
ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_cancelled_by_user_id_fkey` FOREIGN KEY (`cancelled_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_cancellation_check` CHECK ((`cancelled_by_user_id` IS NULL AND `cancellation_reason` IS NULL) OR (`cancelled_by_user_id` IS NOT NULL AND `cancellation_reason` IS NOT NULL AND `cancelled_at` IS NOT NULL));
