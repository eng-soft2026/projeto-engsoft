-- CreateTable
CREATE TABLE `guest` (
    `id` CHAR(36) NOT NULL,
    `reservation_room_id` CHAR(36) NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `cpf` CHAR(11) NOT NULL,
    `birth_date` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `guest_reservation_room_id_idx`(`reservation_room_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `guest` ADD CONSTRAINT `guest_reservation_room_id_fkey` FOREIGN KEY (`reservation_room_id`) REFERENCES `reservation_room`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express them)
ALTER TABLE `guest` ADD CONSTRAINT `guest_cpf_check` CHECK (`cpf` REGEXP '^[0-9]{11}$');
