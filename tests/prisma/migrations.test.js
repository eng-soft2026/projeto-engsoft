import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = join(import.meta.dirname, "../../prisma/migrations");

function readAllMigrationsSql() {
    return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(MIGRATIONS_DIR, entry.name, "migration.sql"))
        .filter((path) => existsSync(path))
        .map((path) => readFileSync(path, "utf8"))
        .join("\n");
}

const AUDIT_LOG_TABLE_PATTERN = /CREATE TABLE `audit_log` \(([\s\S]*?)\n\) /;

function readAuditLogTableBody() {
    const [, body] = readAllMigrationsSql().match(AUDIT_LOG_TABLE_PATTERN);
    return body;
}

describe("prisma migrations", () => {
    it("keeps the overbooking percentage CHECK between 0 and 10 (RN047, RN048)", () => {
        expect(readAllMigrationsSql()).toContain(
            "CHECK (`overbooking_percentage` BETWEEN 0 AND 10)",
        );
    });

    it("lets the address coordinates be NULL until the geocoding exists (RN088)", () => {
        const sql = readAllMigrationsSql();

        expect(sql).toContain("MODIFY `latitude` DECIMAL(9, 6) NULL");
        expect(sql).toContain("MODIFY `longitude` DECIMAL(9, 6) NULL");
    });

    it("keeps the room number unique inside the unit (RN008)", () => {
        expect(readAllMigrationsSql()).toMatch(
            /UNIQUE INDEX `\w+`\(`unit_id`, `number`\)/,
        );
    });

    it("keeps one bed configuration per bed type in a room type", () => {
        expect(readAllMigrationsSql()).toMatch(
            /UNIQUE INDEX `\w+`\(`room_type_id`, `bed_type`\)/,
        );
    });

    it("keeps money as DECIMAL(10, 2), never a float (DT020)", () => {
        const sql = readAllMigrationsSql();

        expect(sql).toContain("`default_price` DECIMAL(10, 2) NOT NULL");
        expect(sql).toMatch(
            /CREATE TABLE `room_price_history`[\s\S]*?`price` DECIMAL\(10, 2\) NOT NULL/,
        );
    });

    it("keeps the hand-written CHECKs of room types, rooms and prices", () => {
        const sql = readAllMigrationsSql();

        expect(sql).toContain("CHECK (`default_price` > 0)");
        expect(sql).toContain("CHECK (`price` > 0)");
        expect(sql).toContain("CHECK (`max_guests` >= 1)");
        expect(sql).toContain("CHECK (`area_m2` > 0)");
        expect(sql).toContain("CHECK (`quantity` >= 1)");
        expect(sql).toContain(
            "CHECK (`valid_until` IS NULL OR `valid_until` >= `valid_from`)",
        );
    });

    it("ties the INACTIVE room status to is_active = 0", () => {
        expect(readAllMigrationsSql()).toContain(
            "CHECK ((`status` = 'INACTIVE' AND `is_active` = 0) OR (`status` <> 'INACTIVE' AND `is_active` = 1))",
        );
    });

    it("keeps every room foreign key as RESTRICT (RN011)", () => {
        const sql = readAllMigrationsSql();
        const foreignKeys = sql.match(
            /ALTER TABLE `(room|room_type|bed_configuration|room_type_history|room_price_history)` ADD CONSTRAINT[^;]*;/g,
        );

        expect(foreignKeys.length).toBeGreaterThanOrEqual(7);
        for (const statement of foreignKeys.filter((s) =>
            s.includes("FOREIGN KEY"),
        )) {
            expect(statement).toContain("ON DELETE RESTRICT");
        }
    });

    it("keeps the hotel acceptance uniqueness by hotel, type and custom label (RN113)", () => {
        expect(readAllMigrationsSql()).toMatch(
            /UNIQUE INDEX `\w+`\(`hotel_id`, `acceptance_type_id`, `custom_label`\)/,
        );
    });

    it("blocks a duplicated amenity pair with a composite primary key (doc 25 §11)", () => {
        const sql = readAllMigrationsSql();

        for (const [table, owner] of [
            ["hotel_amenity", "hotel_id"],
            ["unit_amenity", "unit_id"],
            ["room_type_amenity", "room_type_id"],
            ["room_amenity", "room_id"],
        ]) {
            const [, body] = sql.match(
                new RegExp(String.raw`CREATE TABLE \`${table}\` \(([\s\S]*?)
\) `),
            );

            expect(body).toContain(
                `PRIMARY KEY (\`${owner}\`, \`amenity_id\`)`,
            );
        }
    });

    it("keeps the amenity foreign keys as RESTRICT and the name unique per creator (RN011)", () => {
        const sql = readAllMigrationsSql();
        const foreignKeys = sql.match(
            /ALTER TABLE `(amenity|hotel_amenity|unit_amenity|room_type_amenity|room_amenity)` ADD CONSTRAINT[^;]*;/g,
        );

        expect(foreignKeys).toHaveLength(9);
        for (const statement of foreignKeys) {
            expect(statement).toContain("ON DELETE RESTRICT");
        }
        expect(sql).toMatch(
            /UNIQUE INDEX `\w+`\(`created_by_user_id`, `name`\)/,
        );
    });

    it("stores the audit log snapshots as JSON (doc 25 §25)", () => {
        const body = readAuditLogTableBody();

        expect(body).toContain("`before_data` JSON NULL");
        expect(body).toContain("`after_data` JSON NULL");
    });

    it("keeps audit log rows immutable by design: no updated_at column (RN107)", () => {
        const body = readAuditLogTableBody();

        expect(body).toContain("`created_at`");
        expect(body).not.toContain("`updated_at`");
    });

    it("keeps the audit log actor as a RESTRICT foreign key to user (doc 25 §2 and §28)", () => {
        expect(readAllMigrationsSql()).toMatch(
            /ALTER TABLE `audit_log` ADD CONSTRAINT `\w+` FOREIGN KEY \(`user_id`\) REFERENCES `user`\(`id`\) ON DELETE RESTRICT/,
        );
    });

    it("indexes the audit log by entity and by actor (doc 14 queries)", () => {
        const body = readAuditLogTableBody();

        expect(body).toMatch(
            /INDEX `\w+`\(`entity_type`, `entity_id`, `created_at`\)/,
        );
        expect(body).toMatch(/INDEX `\w+`\(`user_id`, `created_at`\)/);
    });

    it("indexes the rooms by status (doc 25 §27)", () => {
        expect(readAllMigrationsSql()).toContain(
            "CREATE INDEX `room_status_idx` ON `room`(`status`);",
        );
    });

    it("stores only the hash of a password reset token, unique (RF004)", () => {
        const [, body] = readAllMigrationsSql().match(
            /CREATE TABLE `password_reset_token` \(([\s\S]*?)\n\) /,
        );

        expect(body).toContain("`token_hash` CHAR(64) NOT NULL");
        expect(body).toContain("`expires_at` DATETIME(3) NOT NULL");
        expect(body).toContain("`used_at` DATETIME(3) NULL");
        expect(body).not.toMatch(/`token`/);
        expect(body).toMatch(/UNIQUE INDEX `\w+`\(`token_hash`\)/);
        expect(body).toMatch(/INDEX `\w+`\(`user_id`, `used_at`\)/);
    });

    it("keeps the password reset token owner as a RESTRICT foreign key to user", () => {
        expect(readAllMigrationsSql()).toMatch(
            /ALTER TABLE `password_reset_token` ADD CONSTRAINT `\w+` FOREIGN KEY \(`user_id`\) REFERENCES `user`\(`id`\) ON DELETE RESTRICT/,
        );
    });

    it("stores a room price period with DATE bounds and a DECIMAL(10, 2) price (doc 25 §10, DT020)", () => {
        const [, body] = readAllMigrationsSql().match(
            /CREATE TABLE `room_price_period` \(([\s\S]*?)\n\) /,
        );

        expect(body).toContain("`room_id` CHAR(36) NOT NULL");
        expect(body).toContain("`start_date` DATE NOT NULL");
        expect(body).toContain("`end_date` DATE NOT NULL");
        expect(body).toContain("`price` DECIMAL(10, 2) NOT NULL");
        expect(body).toContain("`updated_at` DATETIME(3) NOT NULL");
        expect(body).toMatch(
            /INDEX `\w+`\(`room_id`, `start_date`, `end_date`\)/,
        );
    });

    it("keeps the room price period CHECKs for a positive price and ordered dates (RN025)", () => {
        const sql = readAllMigrationsSql();

        expect(sql).toMatch(
            /ALTER TABLE `room_price_period` ADD CONSTRAINT `\w+` CHECK \(`price` > 0\)/,
        );
        expect(sql).toMatch(
            /ALTER TABLE `room_price_period` ADD CONSTRAINT `\w+` CHECK \(`start_date` <= `end_date`\)/,
        );
    });

    it("keeps the room price period room as a RESTRICT foreign key (RN011)", () => {
        expect(readAllMigrationsSql()).toMatch(
            /ALTER TABLE `room_price_period` ADD CONSTRAINT `\w+` FOREIGN KEY \(`room_id`\) REFERENCES `room`\(`id`\) ON DELETE RESTRICT/,
        );
    });

    describe.each([
        {
            table: "hotel_image",
            owner: "hotel_id",
            parent: "hotel",
            hasCover: true,
        },
        {
            table: "unit_image",
            owner: "unit_id",
            parent: "hotel_unit",
            hasCover: true,
        },
        {
            table: "room_type_image",
            owner: "room_type_id",
            parent: "room_type",
            hasCover: false,
        },
    ])("$table (doc 25 §12)", ({ table, owner, parent, hasCover }) => {
        function readImageTableBody() {
            const sql = readAllMigrationsSql();
            const start = sql.indexOf(`CREATE TABLE \`${table}\` (`);
            expect(start).toBeGreaterThan(-1);
            return sql.slice(start, sql.indexOf("\n) ", start));
        }

        it("stores only the Cloudinary metadata, never the file (RNF029)", () => {
            const body = readImageTableBody();

            expect(body).toContain(`\`${owner}\` CHAR(36) NOT NULL`);
            expect(body).toContain(
                "`cloudinary_public_id` VARCHAR(255) NOT NULL",
            );
            expect(body).toContain("`url` VARCHAR(500) NOT NULL");
            expect(body).toContain("`position` SMALLINT UNSIGNED NOT NULL");
            expect(body).toContain("`format` VARCHAR(20) NOT NULL");
            expect(body).toContain("`bytes` INTEGER UNSIGNED NOT NULL");
            expect(body).toContain("`width` INTEGER UNSIGNED NOT NULL");
            expect(body).toContain("`height` INTEGER UNSIGNED NOT NULL");
            expect(body).toContain("`updated_at` DATETIME(3) NOT NULL");
            expect(body).not.toMatch(/BLOB|BINARY/);
        });

        it(hasCover ? "has the cover flag" : "has no cover flag", () => {
            const body = readImageTableBody();

            if (hasCover) {
                expect(body).toContain(
                    "`is_cover` BOOLEAN NOT NULL DEFAULT false",
                );
                return;
            }
            expect(body).not.toContain("`is_cover`");
        });

        it("keeps the Cloudinary public id unique and indexes the gallery order", () => {
            const body = readImageTableBody();

            expect(body).toMatch(
                /UNIQUE INDEX `\w+`\(`cloudinary_public_id`\)/,
            );
            expect(body).toContain(
                `INDEX \`${table}_${owner}_position_idx\`(\`${owner}\`, \`position\`)`,
            );
        });

        it("keeps the CHECKs for positive bytes and dimensions", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_bytes_check\` CHECK (\`bytes\` > 0);`,
            );
            expect(sql).toContain(
                `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_dimensions_check\` CHECK (\`width\` > 0 AND \`height\` > 0);`,
            );
        });

        it("keeps the owner as a RESTRICT foreign key (RN011)", () => {
            expect(readAllMigrationsSql()).toContain(
                `FOREIGN KEY (\`${owner}\`) REFERENCES \`${parent}\`(\`id\`) ON DELETE RESTRICT`,
            );
        });
    });

    describe.each([
        { table: "unit_block", owner: "unit_id", parent: "hotel_unit" },
        { table: "room_block", owner: "room_id", parent: "room" },
    ])("$table (doc 25 §13)", ({ table, owner, parent }) => {
        function readBlockTableBody() {
            const sql = readAllMigrationsSql();
            const start = sql.indexOf(`CREATE TABLE \`${table}\` (`);
            expect(start).toBeGreaterThan(-1);
            return sql.slice(start, sql.indexOf("\n) ", start));
        }

        it("stores the blocked period, the reason and the author (RF014, RF020)", () => {
            const body = readBlockTableBody();

            expect(body).toContain(`\`${owner}\` CHAR(36) NOT NULL`);
            expect(body).toContain("`start_at` DATE NOT NULL");
            expect(body).toContain("`end_at` DATE NOT NULL");
            expect(body).toContain("`reason` VARCHAR(500) NOT NULL");
            expect(body).toContain("`created_by_user_id` CHAR(36) NOT NULL");
            expect(body).toContain(
                "`created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)",
            );
            expect(body).not.toContain("`updated_at`");
        });

        it("indexes the conflict query of the availability (doc 25 §27)", () => {
            expect(readBlockTableBody()).toContain(
                `INDEX \`${table}_${owner}_start_at_end_at_idx\`(\`${owner}\`, \`start_at\`, \`end_at\`)`,
            );
        });

        it("keeps the CHECK of the half-open period (doc 25 §13, §30)", () => {
            expect(readAllMigrationsSql()).toContain(
                `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_dates_check\` CHECK (\`start_at\` < \`end_at\`);`,
            );
        });

        it("keeps the target and the author as RESTRICT foreign keys (RN011)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${owner}_fkey\` FOREIGN KEY (\`${owner}\`) REFERENCES \`${parent}\`(\`id\`) ON DELETE RESTRICT`,
            );
            expect(sql).toContain(
                `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_created_by_user_id_fkey\` FOREIGN KEY (\`created_by_user_id\`) REFERENCES \`user\`(\`id\`) ON DELETE RESTRICT`,
            );
        });
    });
    function readTableBody(table) {
        const sql = readAllMigrationsSql();
        const start = sql.indexOf(`CREATE TABLE \`${table}\` (`);
        expect(start).toBeGreaterThan(-1);
        return sql.slice(start, sql.indexOf("\n) ", start));
    }

    it("stores a search of a signed-in user with dates, guests and JSON filters (doc 25 §23, RF086)", () => {
        const body = readTableBody("search_history");

        expect(body).toContain("`user_id` CHAR(36) NOT NULL");
        expect(body).toContain("`destination` VARCHAR(200) NOT NULL");
        expect(body).toContain("`check_in` DATE NOT NULL");
        expect(body).toContain("`check_out` DATE NOT NULL");
        expect(body).toContain("`guests` SMALLINT UNSIGNED NOT NULL");
        expect(body).toContain("`filters` JSON NOT NULL");
        expect(body).toContain(
            "INDEX `search_history_user_id_created_at_idx`(`user_id`, `created_at`)",
        );
    });

    it("keeps the search history CHECKs for ordered dates and at least one guest", () => {
        const sql = readAllMigrationsSql();

        expect(sql).toContain(
            "ALTER TABLE `search_history` ADD CONSTRAINT `search_history_dates_check` CHECK (`check_in` < `check_out`);",
        );
        expect(sql).toContain(
            "ALTER TABLE `search_history` ADD CONSTRAINT `search_history_guests_check` CHECK (`guests` >= 1);",
        );
    });

    it("keeps the search history owner as a RESTRICT foreign key to user", () => {
        expect(readAllMigrationsSql()).toMatch(
            /ALTER TABLE `search_history` ADD CONSTRAINT `\w+` FOREIGN KEY \(`user_id`\) REFERENCES `user`\(`id`\) ON DELETE RESTRICT/,
        );
    });

    describe.each(["search_impression", "search_click"])(
        "%s (doc 25 §23, RF132-133)",
        (table) => {
            it("records the unit with an optional user and search, without updated_at", () => {
                const body = readTableBody(table);

                expect(body).toContain("`unit_id` CHAR(36) NOT NULL");
                expect(body).toContain("`user_id` CHAR(36) NULL");
                expect(body).toContain("`search_id` CHAR(36) NULL");
                expect(body).not.toContain("`updated_at`");
            });

            it("indexes the unit by date for CTR and relevance (doc 25 §27)", () => {
                expect(readTableBody(table)).toContain(
                    `INDEX \`${table}_unit_id_created_at_idx\`(\`unit_id\`, \`created_at\`)`,
                );
            });

            it.each([
                ["user_id", "user"],
                ["unit_id", "hotel_unit"],
                ["search_id", "search_history"],
            ])("keeps %s as a RESTRICT foreign key to %s", (column, parent) => {
                expect(readAllMigrationsSql()).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${parent}\`(\`id\`) ON DELETE RESTRICT`,
                );
            });
        },
    );

    describe("reservations (doc 25 §14)", () => {
        it("keeps the hold of a reservation unique so a hold books once (BE-42)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `reservation` ADD COLUMN `hold_id` CHAR(36) NULL;",
            );
            expect(sql).toContain(
                "CREATE UNIQUE INDEX `reservation_hold_id_key` ON `reservation`(`hold_id`);",
            );
        });

        const MONEY_COLUMNS = Object.freeze({
            reservation: [
                "subtotal_amount",
                "discount_amount",
                "gross_amount",
                "service_fee",
                "platform_commission",
                "total_amount",
            ],
            reservation_room: [
                "base_price_snapshot",
                "subtotal_amount",
                "discount_amount",
                "gross_amount",
                "service_fee",
                "platform_commission",
                "total_price",
            ],
            reservation_room_night: ["applied_price"],
        });

        it.each(Object.entries(MONEY_COLUMNS))(
            "keeps the money of %s as DECIMAL(12, 2) (doc 25 §2, DT020)",
            (table, columns) => {
                const body = readTableBody(table);

                for (const column of columns) {
                    expect(body).toContain(
                        `\`${column}\` DECIMAL(12, 2) NOT NULL`,
                    );
                }
            },
        );

        it("stores the stay dates, the unique code and the hold of the reservation", () => {
            const body = readTableBody("reservation");

            expect(body).toContain("`user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`check_in` DATE NOT NULL");
            expect(body).toContain("`check_out` DATE NOT NULL");
            expect(body).toContain("`hold_expires_at` DATETIME(3) NULL");
            expect(body).toContain(
                "`status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'PARTIALLY_CANCELLED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') NOT NULL DEFAULT 'PENDING_PAYMENT'",
            );
            expect(body).toContain(
                "UNIQUE INDEX `reservation_code_key`(`code`)",
            );
        });

        it.each([
            ["reservation_user_id_idx", "`user_id`"],
            ["reservation_check_in_check_out_idx", "`check_in`, `check_out`"],
            ["reservation_status_idx", "`status`"],
            [
                "reservation_status_hold_expires_at_idx",
                "`status`, `hold_expires_at`",
            ],
        ])("indexes the reservation with %s (doc 25 §27)", (name, columns) => {
            expect(readTableBody("reservation")).toContain(
                `INDEX \`${name}\`(${columns})`,
            );
        });

        it("stores the snapshots and the optional promotion of the reserved room", () => {
            const body = readTableBody("reservation_room");

            expect(body).toContain(
                "`room_type_name_snapshot` VARCHAR(150) NOT NULL",
            );
            expect(body).toContain(
                "`room_number_snapshot` VARCHAR(20) NOT NULL",
            );
            expect(body).toContain(
                "`unit_name_snapshot` VARCHAR(150) NOT NULL",
            );
            expect(body).toContain("`promotion_id` CHAR(36) NULL");
            expect(body).toContain(
                "`promotion_name_snapshot` VARCHAR(150) NULL",
            );
            expect(body).toContain(
                "`discount_type_snapshot` ENUM('PERCENTAGE', 'FIXED_AMOUNT') NULL",
            );
            expect(body).toContain(
                "`discount_value_snapshot` DECIMAL(12, 2) NULL",
            );
            expect(body).toContain(
                "`status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') NOT NULL DEFAULT 'PENDING_PAYMENT'",
            );
            expect(body).toContain(
                "INDEX `reservation_room_room_id_idx`(`room_id`)",
            );
            expect(body).toContain(
                "INDEX `reservation_room_promotion_id_idx`(`promotion_id`)",
            );
        });

        it("keeps one price per night of a reserved room (doc 25 §14, §27)", () => {
            const body = readTableBody("reservation_room_night");

            expect(body).toContain("`stay_date` DATE NOT NULL");
            expect(body).toContain(
                "`price_source` ENUM('PERIOD', 'ROOM', 'ROOM_TYPE') NOT NULL",
            );
            expect(body).toContain(
                "UNIQUE INDEX `reservation_room_night_reservation_room_id_stay_date_key`(`reservation_room_id`, `stay_date`)",
            );
        });

        it("does not lock a room night across reservations, since cancelled rows stay as history", () => {
            expect(readAllMigrationsSql()).not.toMatch(
                /UNIQUE INDEX `\w+`\(`room_id`, `stay_date`\)/,
            );
        });

        it.each([
            ["reservation", "user_id", "user"],
            ["reservation_room", "reservation_id", "reservation"],
            ["reservation_room", "room_id", "room"],
            [
                "reservation_room_night",
                "reservation_room_id",
                "reservation_room",
            ],
        ])(
            "keeps %s.%s as a RESTRICT foreign key to %s",
            (table, column, parent) => {
                expect(readAllMigrationsSql()).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${parent}\`(\`id\`) ON DELETE RESTRICT`,
                );
            },
        );

        it("keeps the reservation CHECKs for dates, non-negative money and RN111 totals", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `reservation` ADD CONSTRAINT `reservation_dates_check` CHECK (`check_in` < `check_out`);",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation` ADD CONSTRAINT `reservation_amounts_check` CHECK (`subtotal_amount` >= 0 AND `discount_amount` >= 0 AND `gross_amount` >= 0 AND `service_fee` >= 0 AND `platform_commission` >= 0 AND `total_amount` >= 0);",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation` ADD CONSTRAINT `reservation_totals_check` CHECK (`gross_amount` = `subtotal_amount` - `discount_amount` AND `total_amount` = `gross_amount` + `service_fee`);",
            );
        });

        it("keeps the reserved room CHECKs for money, RN111 totals and the discount snapshot", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_amounts_check` CHECK (`base_price_snapshot` >= 0 AND `subtotal_amount` >= 0 AND `discount_amount` >= 0 AND `gross_amount` >= 0 AND `service_fee` >= 0 AND `platform_commission` >= 0 AND `total_price` >= 0);",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_totals_check` CHECK (`gross_amount` = `subtotal_amount` - `discount_amount` AND `total_price` = `gross_amount` + `service_fee`);",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_discount_snapshot_check` CHECK ((`discount_type_snapshot` IS NULL AND `discount_value_snapshot` IS NULL) OR (`discount_type_snapshot` IS NOT NULL AND `discount_value_snapshot` > 0));",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation_room_night` ADD CONSTRAINT `reservation_room_night_price_check` CHECK (`applied_price` >= 0);",
            );
        });
    });

    describe("reservation_room cancellation (doc 25 §14)", () => {
        it("adds the cancellation date, reason and author to reservation_room", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `reservation_room` ADD COLUMN `cancellation_reason` VARCHAR(1000) NULL,",
            );
            expect(sql).toContain(
                "ADD COLUMN `cancelled_at` DATETIME(3) NULL,",
            );
            expect(sql).toContain(
                "ADD COLUMN `cancelled_by_user_id` CHAR(36) NULL;",
            );
            expect(sql).toContain(
                "CREATE INDEX `reservation_room_cancelled_by_user_id_idx` ON `reservation_room`(`cancelled_by_user_id`);",
            );
        });

        it("keeps reservation_room.cancelled_by_user_id as a RESTRICT foreign key", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_cancelled_by_user_id_fkey` FOREIGN KEY (`cancelled_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT",
            );
        });

        it("requires the cancellation date when a reason is stored", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_cancellation_check` CHECK (`cancellation_reason` IS NULL OR `cancelled_at` IS NOT NULL);",
            );
        });
    });

    describe("guest replacement (doc 25 §15)", () => {
        it("adds the nullable replacement date to guest", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `guest` ADD COLUMN `replaced_at` DATETIME(3) NULL;",
            );
        });
    });

    describe("notifications (doc 25 §21)", () => {
        it("stores an in-app notification with JSON metadata and a read flag", () => {
            const body = readTableBody("notification");

            expect(body).toContain("`user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`type` VARCHAR(50) NOT NULL");
            expect(body).toContain("`title` VARCHAR(150) NOT NULL");
            expect(body).toContain("`message` VARCHAR(1000) NOT NULL");
            expect(body).toContain("`metadata` JSON NOT NULL");
            expect(body).toContain("`is_read` BOOLEAN NOT NULL DEFAULT false");
            expect(body).not.toContain("`updated_at`");
            expect(body).toContain(
                "INDEX `notification_user_id_is_read_created_at_idx`(`user_id`, `is_read`, `created_at`)",
            );
        });

        it("stores an e-mail delivery with status, attempts and the last error", () => {
            const body = readTableBody("email_delivery");

            expect(body).toContain("`user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`notification_id` CHAR(36) NULL");
            expect(body).toContain("`recipient` VARCHAR(254) NOT NULL");
            expect(body).toContain("`subject` VARCHAR(200) NOT NULL");
            expect(body).toContain(
                "`status` ENUM('PENDING', 'SENT', 'FAILED') NOT NULL DEFAULT 'PENDING'",
            );
            expect(body).toContain(
                "`attempt_count` SMALLINT UNSIGNED NOT NULL DEFAULT 0",
            );
            expect(body).toContain("`last_error` VARCHAR(1000) NULL");
            expect(body).toContain("`sent_at` DATETIME(3) NULL");
            expect(body).toContain(
                "INDEX `email_delivery_status_created_at_idx`(`status`, `created_at`)",
            );
        });

        it.each([
            ["notification", "user_id", "user"],
            ["email_delivery", "user_id", "user"],
            ["email_delivery", "notification_id", "notification"],
        ])(
            "keeps %s.%s as a RESTRICT foreign key to %s",
            (table, column, parent) => {
                expect(readAllMigrationsSql()).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${parent}\`(\`id\`) ON DELETE RESTRICT`,
                );
            },
        );

        it("keeps sent_at and the attempts consistent with a sent e-mail", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `email_delivery` ADD CONSTRAINT `email_delivery_sent_at_check` CHECK ((`status` = 'SENT') = (`sent_at` IS NOT NULL));",
            );
            expect(sql).toContain(
                "ALTER TABLE `email_delivery` ADD CONSTRAINT `email_delivery_attempt_count_check` CHECK (`status` <> 'SENT' OR `attempt_count` >= 1);",
            );
        });
    });

    describe("job_execution (doc 25 §22, doc 24)", () => {
        it("stores the job type, optional reference, payload, attempts and correlation id", () => {
            const body = readTableBody("job_execution");

            expect(body).toContain("`type` VARCHAR(50) NOT NULL");
            expect(body).toContain("`reference_type` VARCHAR(50) NULL");
            expect(body).toContain("`reference_id` VARCHAR(255) NULL");
            expect(body).toContain(
                "`status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'RETRY_SCHEDULED', 'DEAD_LETTERED') NOT NULL DEFAULT 'PENDING'",
            );
            expect(body).toContain(
                "`attempts` SMALLINT UNSIGNED NOT NULL DEFAULT 0",
            );
            expect(body).toContain("`payload` JSON NOT NULL");
            expect(body).toContain("`last_error` VARCHAR(1000) NULL");
            expect(body).toContain("`correlation_id` VARCHAR(64) NOT NULL");
            expect(body).toContain(
                "`scheduled_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)",
            );
            expect(body).toContain("`executed_at` DATETIME(3) NULL");
            expect(body).not.toContain("`updated_at`");
        });

        it.each([
            [
                "job_execution_status_scheduled_at_idx",
                "`status`, `scheduled_at`",
            ],
            [
                "job_execution_reference_type_reference_id_idx",
                "`reference_type`, `reference_id`",
            ],
        ])("indexes the job with %s", (name, columns) => {
            expect(readTableBody("job_execution")).toContain(
                `INDEX \`${name}\`(${columns})`,
            );
        });

        it("keeps the CHECKs for at most 3 attempts, a complete reference and a completed execution", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `job_execution` ADD CONSTRAINT `job_execution_attempts_check` CHECK (`attempts` BETWEEN 0 AND 3);",
            );
            expect(sql).toContain(
                "ALTER TABLE `job_execution` ADD CONSTRAINT `job_execution_reference_check` CHECK ((`reference_type` IS NULL) = (`reference_id` IS NULL));",
            );
            expect(sql).toContain(
                "ALTER TABLE `job_execution` ADD CONSTRAINT `job_execution_executed_at_check` CHECK (`status` <> 'COMPLETED' OR `executed_at` IS NOT NULL);",
            );
        });
    });

    describe("guest (doc 25 §15)", () => {
        it("stores the guest name, normalized CPF and birth date per reserved room", () => {
            const body = readTableBody("guest");

            expect(body).toContain("`reservation_room_id` CHAR(36) NOT NULL");
            expect(body).toContain("`full_name` VARCHAR(150) NOT NULL");
            expect(body).toContain("`cpf` CHAR(11) NOT NULL");
            expect(body).toContain("`birth_date` DATE NOT NULL");
            expect(body).toContain(
                "INDEX `guest_reservation_room_id_idx`(`reservation_room_id`)",
            );
            expect(body).not.toContain("UNIQUE INDEX");
            expect(body).not.toContain("`updated_at`");
        });

        it("keeps guest.reservation_room_id as a RESTRICT foreign key", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `guest` ADD CONSTRAINT `guest_reservation_room_id_fkey` FOREIGN KEY (`reservation_room_id`) REFERENCES `reservation_room`(`id`) ON DELETE RESTRICT",
            );
        });

        it("keeps the CPF as 11 digits (RN014)", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `guest` ADD CONSTRAINT `guest_cpf_check` CHECK (`cpf` REGEXP '^[0-9]{11}$');",
            );
        });
    });

    describe("reviews (doc 25 §18)", () => {
        it("stores one review per reserved room with overall score, comment and hidden flag (RN052, RN054)", () => {
            const body = readTableBody("review");

            expect(body).toContain("`reservation_room_id` CHAR(36) NOT NULL");
            expect(body).toContain("`user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`overall_score` TINYINT UNSIGNED NOT NULL");
            expect(body).toContain("`comment` VARCHAR(2000) NOT NULL");
            expect(body).toContain(
                "`is_hidden` BOOLEAN NOT NULL DEFAULT false",
            );
            expect(body).toContain(
                "UNIQUE INDEX `review_reservation_room_id_key`(`reservation_room_id`)",
            );
            expect(body).toContain("INDEX `review_user_id_idx`(`user_id`)");
            expect(body).not.toContain("`updated_at`");
        });

        it("stores one score per criterion of a review (RN053)", () => {
            const body = readTableBody("review_score");

            expect(body).toContain("`review_id` CHAR(36) NOT NULL");
            expect(body).toContain(
                "`criterion` ENUM('CLEANLINESS', 'LOCATION', 'SERVICE', 'COMFORT', 'VALUE_FOR_MONEY') NOT NULL",
            );
            expect(body).toContain("`score` TINYINT UNSIGNED NOT NULL");
            expect(body).toContain(
                "UNIQUE INDEX `review_score_review_id_criterion_key`(`review_id`, `criterion`)",
            );
        });

        it("keeps the review foreign keys as RESTRICT", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `review` ADD CONSTRAINT `review_reservation_room_id_fkey` FOREIGN KEY (`reservation_room_id`) REFERENCES `reservation_room`(`id`) ON DELETE RESTRICT",
            );
            expect(sql).toContain(
                "ALTER TABLE `review` ADD CONSTRAINT `review_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT",
            );
            expect(sql).toContain(
                "ALTER TABLE `review_score` ADD CONSTRAINT `review_score_review_id_fkey` FOREIGN KEY (`review_id`) REFERENCES `review`(`id`) ON DELETE RESTRICT",
            );
        });

        it("keeps the overall and criterion scores between 1 and 5 (RN052)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `review` ADD CONSTRAINT `review_overall_score_check` CHECK (`overall_score` BETWEEN 1 AND 5);",
            );
            expect(sql).toContain(
                "ALTER TABLE `review_score` ADD CONSTRAINT `review_score_score_check` CHECK (`score` BETWEEN 1 AND 5);",
            );
        });

        it("stores review media of the review or of an author comment (RN080, doc 22)", () => {
            const body = readTableBody("review_media");

            expect(body).toContain("`review_id` CHAR(36) NOT NULL");
            expect(body).toContain("`review_comment_id` CHAR(36) NULL");
            expect(body).toContain("`type` ENUM('IMAGE', 'VIDEO') NOT NULL");
            expect(body).toContain(
                "`cloudinary_public_id` VARCHAR(255) NOT NULL",
            );
            expect(body).toContain("`url` VARCHAR(500) NOT NULL");
            expect(body).toContain("`format` VARCHAR(20) NOT NULL");
            expect(body).toContain("`bytes` INTEGER UNSIGNED NOT NULL");
            expect(body).toContain("`width` INTEGER UNSIGNED NULL");
            expect(body).toContain("`height` INTEGER UNSIGNED NULL");
            expect(body).toContain("`duration_seconds` DECIMAL(6, 2) NULL");
            expect(body).toContain(
                "UNIQUE INDEX `review_media_cloudinary_public_id_key`(`cloudinary_public_id`)",
            );
            expect(body).toContain(
                "INDEX `review_media_review_id_idx`(`review_id`)",
            );
            expect(body).toContain(
                "INDEX `review_media_review_comment_id_idx`(`review_comment_id`)",
            );
        });

        it("stores the review thread without update or delete marks (RN055, RN056)", () => {
            const body = readTableBody("review_comment");

            expect(body).toContain("`review_id` CHAR(36) NOT NULL");
            expect(body).toContain("`author_user_id` CHAR(36) NOT NULL");
            expect(body).toContain(
                "`type` ENUM('AUTHOR_COMMENT', 'MANAGER_REPLY') NOT NULL",
            );
            expect(body).toContain("`content` VARCHAR(2000) NOT NULL");
            expect(body).toContain(
                "INDEX `review_comment_review_id_created_at_idx`(`review_id`, `created_at`)",
            );
            expect(body).not.toContain("`updated_at`");
            expect(body).not.toContain("`deleted_at`");
        });

        it("stores review reports with reason and status (RN057)", () => {
            const body = readTableBody("review_report");

            expect(body).toContain("`review_id` CHAR(36) NOT NULL");
            expect(body).toContain("`reported_by_user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`reason` VARCHAR(1000) NOT NULL");
            expect(body).toContain(
                "`status` ENUM('PENDING', 'REVIEWED', 'ACCEPTED', 'REJECTED') NOT NULL DEFAULT 'PENDING'",
            );
            expect(body).toContain("`reviewed_by_user_id` CHAR(36) NULL");
            expect(body).toContain("`reviewed_at` DATETIME(3) NULL");
            expect(body).toContain(
                "INDEX `review_report_status_created_at_idx`(`status`, `created_at`)",
            );
        });

        it("keeps the review extras foreign keys as RESTRICT", () => {
            const sql = readAllMigrationsSql();

            for (const [table, column, target] of [
                ["review_media", "review_id", "review"],
                ["review_media", "review_comment_id", "review_comment"],
                ["review_comment", "review_id", "review"],
                ["review_comment", "author_user_id", "user"],
                ["review_report", "review_id", "review"],
                ["review_report", "reported_by_user_id", "user"],
                ["review_report", "reviewed_by_user_id", "user"],
            ]) {
                expect(sql).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${target}\`(\`id\`) ON DELETE RESTRICT`,
                );
            }
        });

        it("checks review media size, dimensions and video duration (RN083)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `review_media` ADD CONSTRAINT `review_media_bytes_check` CHECK (`bytes` > 0);",
            );
            expect(sql).toContain(
                "ALTER TABLE `review_media` ADD CONSTRAINT `review_media_dimensions_check` CHECK ((`width` IS NULL OR `width` > 0) AND (`height` IS NULL OR `height` > 0));",
            );
            expect(sql).toContain(
                "ALTER TABLE `review_media` ADD CONSTRAINT `review_media_duration_check` CHECK ((`type` = 'IMAGE' AND `duration_seconds` IS NULL) OR (`type` = 'VIDEO' AND `duration_seconds` > 0));",
            );
        });

        it("keeps reviewed_at set only after the report leaves PENDING", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `review_report` ADD CONSTRAINT `review_report_review_state_check` CHECK ((`status` = 'PENDING' AND `reviewed_at` IS NULL) OR (`status` <> 'PENDING' AND `reviewed_at` IS NOT NULL));",
            );
        });

        it("keeps favorite list names unique per user and list kind (RN059)", () => {
            for (const table of ["favorite_hotel_list", "favorite_room_list"]) {
                const body = readTableBody(table);

                expect(body).toContain("`user_id` CHAR(36) NOT NULL");
                expect(body).toContain("`name` VARCHAR(100) NOT NULL");
                expect(body).toContain(
                    `UNIQUE INDEX \`${table}_user_id_name_key\`(\`user_id\`, \`name\`)`,
                );
            }
        });

        it("keeps each hotel or room at most once per favorite list (RN058)", () => {
            for (const [table, column] of [
                ["favorite_hotel_item", "hotel_id"],
                ["favorite_room_item", "room_id"],
            ]) {
                const body = readTableBody(table);

                expect(body).toContain("`list_id` CHAR(36) NOT NULL");
                expect(body).toContain(`\`${column}\` CHAR(36) NOT NULL`);
                expect(body).toContain(
                    `UNIQUE INDEX \`${table}_list_id_${column}_key\`(\`list_id\`, \`${column}\`)`,
                );
                expect(body).toContain(
                    `INDEX \`${table}_${column}_idx\`(\`${column}\`)`,
                );
            }
        });

        it("keeps the favorites foreign keys as RESTRICT", () => {
            const sql = readAllMigrationsSql();

            for (const [table, column, target] of [
                ["favorite_hotel_list", "user_id", "user"],
                ["favorite_hotel_item", "list_id", "favorite_hotel_list"],
                ["favorite_hotel_item", "hotel_id", "hotel"],
                ["favorite_room_list", "user_id", "user"],
                ["favorite_room_item", "list_id", "favorite_room_list"],
                ["favorite_room_item", "room_id", "room"],
            ]) {
                expect(sql).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${target}\`(\`id\`) ON DELETE RESTRICT`,
                );
            }
        });
    });

    describe("promotions (doc 25 §20, doc 23, RN091-098)", () => {
        it("stores the discount, the offer and stay periods and the usage counters", () => {
            const body = readTableBody("promotion");

            expect(body).toContain("`created_by_user_id` CHAR(36) NOT NULL");
            expect(body).toContain("`name` VARCHAR(150) NOT NULL");
            expect(body).toContain(
                "`discount_type` ENUM('PERCENTAGE', 'FIXED_AMOUNT') NOT NULL",
            );
            expect(body).toContain("`discount_value` DECIMAL(12, 2) NOT NULL");
            for (const column of [
                "valid_from",
                "valid_until",
                "stay_from",
                "stay_until",
            ]) {
                expect(body).toContain(`\`${column}\` DATE NOT NULL`);
            }
            expect(body).toContain(
                "`minimum_nights` SMALLINT UNSIGNED NOT NULL DEFAULT 1",
            );
            expect(body).toContain(
                "`minimum_subtotal_amount` DECIMAL(12, 2) NULL",
            );
            expect(body).toContain("`usage_limit` INTEGER UNSIGNED NULL");
            expect(body).toContain(
                "`usage_count` INTEGER UNSIGNED NOT NULL DEFAULT 0",
            );
            expect(body).toContain("`is_active` BOOLEAN NOT NULL DEFAULT true");
            expect(body).toContain(
                "INDEX `promotion_is_active_valid_from_valid_until_idx`(`is_active`, `valid_from`, `valid_until`)",
            );
        });

        it("keeps the CHECKs for the discount range, the periods, the minimums and the usage limit", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_discount_value_check` CHECK ((`discount_type` = 'PERCENTAGE' AND `discount_value` BETWEEN 1 AND 70) OR (`discount_type` = 'FIXED_AMOUNT' AND `discount_value` >= 1.00));",
            );
            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_valid_period_check` CHECK (`valid_until` >= `valid_from`);",
            );
            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_stay_period_check` CHECK (`stay_until` >= `stay_from`);",
            );
            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_minimum_nights_check` CHECK (`minimum_nights` >= 1);",
            );
            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_minimum_subtotal_check` CHECK (`minimum_subtotal_amount` IS NULL OR `minimum_subtotal_amount` > 0);",
            );
            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_usage_check` CHECK (`usage_limit` IS NULL OR (`usage_limit` >= 1 AND `usage_count` <= `usage_limit`));",
            );
        });

        it.each([
            ["promotion_hotel", "hotel_id", "hotel"],
            ["promotion_unit", "unit_id", "hotel_unit"],
            ["promotion_room_type", "room_type_id", "room_type"],
            ["promotion_room", "room_id", "room"],
        ])(
            "links %s by a composite key with RESTRICT foreign keys",
            (table, column, target) => {
                const body = readTableBody(table);
                const sql = readAllMigrationsSql();

                expect(body).toContain("`promotion_id` CHAR(36) NOT NULL");
                expect(body).toContain(`\`${column}\` CHAR(36) NOT NULL`);
                expect(body).toContain(
                    `PRIMARY KEY (\`promotion_id\`, \`${column}\`)`,
                );
                expect(body).toContain(
                    `INDEX \`${table}_${column}_idx\`(\`${column}\`)`,
                );
                expect(sql).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_promotion_id_fkey\` FOREIGN KEY (\`promotion_id\`) REFERENCES \`promotion\`(\`id\`) ON DELETE RESTRICT`,
                );
                expect(sql).toContain(
                    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${table}_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${target}\`(\`id\`) ON DELETE RESTRICT`,
                );
            },
        );

        it("links the promotion creator and the reserved room snapshot with RESTRICT", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `promotion` ADD CONSTRAINT `promotion_created_by_user_id_fkey` FOREIGN KEY (`created_by_user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT",
            );
            expect(sql).toContain(
                "ALTER TABLE `reservation_room` ADD CONSTRAINT `reservation_room_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotion`(`id`) ON DELETE RESTRICT",
            );
        });
    });

    describe("daily_metric (doc 25 §24, doc 14)", () => {
        it("stores the day, the scope and the zeroed metrics", () => {
            const body = readTableBody("daily_metric");

            expect(body).toContain("`date` DATE NOT NULL");
            expect(body).toContain("`scope_key` VARCHAR(120) NOT NULL");
            for (const column of ["hotel_id", "unit_id", "room_type_id"]) {
                expect(body).toContain(`\`${column}\` CHAR(36) NULL`);
            }
            for (const column of [
                "gross_revenue",
                "net_revenue",
                "platform_commission",
                "service_fee_revenue",
                "refunds_amount",
            ]) {
                expect(body).toContain(
                    `\`${column}\` DECIMAL(12, 2) NOT NULL DEFAULT 0`,
                );
            }
            for (const column of [
                "reservations_count",
                "cancellations_count",
                "no_show_count",
                "completed_stays",
            ]) {
                expect(body).toContain(
                    `\`${column}\` INTEGER UNSIGNED NOT NULL DEFAULT 0`,
                );
            }
            expect(body).toContain(
                "`occupancy_rate` DECIMAL(5, 2) NOT NULL DEFAULT 0",
            );
            expect(body).toContain("`updated_at` DATETIME(3) NOT NULL");
        });

        it("keeps one row per day and scope for an idempotent upsert", () => {
            const body = readTableBody("daily_metric");

            expect(body).toContain(
                "UNIQUE INDEX `daily_metric_date_scope_key_key`(`date`, `scope_key`)",
            );
            expect(body).toContain(
                "INDEX `daily_metric_hotel_id_date_idx`(`hotel_id`, `date`)",
            );
        });

        it("keeps the CHECKs for non-negative amounts and a 0-100 occupancy", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_amounts_check` CHECK (`gross_revenue` >= 0 AND `net_revenue` >= 0 AND `platform_commission` >= 0 AND `service_fee_revenue` >= 0 AND `refunds_amount` >= 0);",
            );
            expect(sql).toContain(
                "ALTER TABLE `daily_metric` ADD CONSTRAINT `daily_metric_occupancy_rate_check` CHECK (`occupancy_rate` BETWEEN 0 AND 100);",
            );
        });

        it("keeps the daily metric foreign keys as RESTRICT", () => {
            const sql = readAllMigrationsSql();

            for (const [column, target] of [
                ["hotel_id", "hotel"],
                ["unit_id", "hotel_unit"],
                ["room_type_id", "room_type"],
            ]) {
                expect(sql).toContain(
                    `ALTER TABLE \`daily_metric\` ADD CONSTRAINT \`daily_metric_${column}_fkey\` FOREIGN KEY (\`${column}\`) REFERENCES \`${target}\`(\`id\`) ON DELETE RESTRICT`,
                );
            }
        });
    });

    describe("payments (doc 25 §16, doc 12)", () => {
        it("creates payment with Decimal money and the doc enums", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toMatch(
                /CREATE TABLE `payment`[\s\S]*?`amount` DECIMAL\(12, 2\) NOT NULL/,
            );
            expect(sql).toContain(
                "`method` ENUM('CREDIT_CARD', 'DEBIT_CARD', 'PIX') NOT NULL",
            );
            expect(sql).toContain(
                "`status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED') NOT NULL DEFAULT 'PENDING'",
            );
            expect(sql).toContain(
                "`installments` TINYINT UNSIGNED NOT NULL DEFAULT 1",
            );
        });

        it("keeps the Stripe payment intent unique and optional", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "`stripe_payment_intent_id` VARCHAR(255) NULL",
            );
            expect(sql).toContain(
                "UNIQUE INDEX `payment_stripe_payment_intent_id_key`(`stripe_payment_intent_id`)",
            );
        });

        it("keeps installments between 1 and 12 and the amount positive", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain(
                "ALTER TABLE `payment` ADD CONSTRAINT `payment_installments_check` CHECK (`installments` BETWEEN 1 AND 12);",
            );
            expect(sql).toContain(
                "ALTER TABLE `payment` ADD CONSTRAINT `payment_amount_check` CHECK (`amount` > 0);",
            );
        });

        it("keeps one row per Stripe event for idempotent webhooks (RNF015, RNF016)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain("`stripe_event_id` VARCHAR(255) NOT NULL");
            expect(sql).toContain(
                "UNIQUE INDEX `stripe_webhook_event_stripe_event_id_key`(`stripe_event_id`)",
            );
            expect(sql).toContain(
                "`status` ENUM('RECEIVED', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'RECEIVED'",
            );
            expect(sql).toMatch(
                /CREATE TABLE `stripe_webhook_event`[\s\S]*?`payload` JSON NOT NULL/,
            );
        });

        it("keeps the payment foreign key as RESTRICT", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `payment` ADD CONSTRAINT `payment_reservation_id_fkey` FOREIGN KEY (`reservation_id`) REFERENCES `reservation`(`id`) ON DELETE RESTRICT",
            );
        });
    });

    describe("refunds (doc 25 §17, doc 12)", () => {
        it("creates refund with Decimal money and the doc status", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toMatch(
                /CREATE TABLE `refund`[\s\S]*?`amount` DECIMAL\(12, 2\) NOT NULL/,
            );
            expect(sql).toContain(
                "`status` ENUM('REQUESTED', 'PROCESSING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'REQUESTED'",
            );
        });

        it("links each refund to a payment and a reserved room (RN065, RN112)", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toMatch(
                /CREATE TABLE `refund`[\s\S]*?`payment_id` CHAR\(36\) NOT NULL/,
            );
            expect(sql).toMatch(
                /CREATE TABLE `refund`[\s\S]*?`reservation_room_id` CHAR\(36\) NOT NULL/,
            );
            expect(sql).toContain(
                "ALTER TABLE `refund` ADD CONSTRAINT `refund_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON DELETE RESTRICT",
            );
            expect(sql).toContain(
                "ALTER TABLE `refund` ADD CONSTRAINT `refund_reservation_room_id_fkey` FOREIGN KEY (`reservation_room_id`) REFERENCES `reservation_room`(`id`) ON DELETE RESTRICT",
            );
        });

        it("keeps the Stripe refund id unique and optional", () => {
            const sql = readAllMigrationsSql();

            expect(sql).toContain("`stripe_refund_id` VARCHAR(255) NULL");
            expect(sql).toContain(
                "UNIQUE INDEX `refund_stripe_refund_id_key`(`stripe_refund_id`)",
            );
        });

        it("keeps the refund amount positive", () => {
            expect(readAllMigrationsSql()).toContain(
                "ALTER TABLE `refund` ADD CONSTRAINT `refund_amount_check` CHECK (`amount` > 0);",
            );
        });
    });
});
