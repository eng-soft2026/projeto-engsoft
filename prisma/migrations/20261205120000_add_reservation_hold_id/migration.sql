-- AlterTable
ALTER TABLE `reservation` ADD COLUMN `hold_id` CHAR(36) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `reservation_hold_id_key` ON `reservation`(`hold_id`);
