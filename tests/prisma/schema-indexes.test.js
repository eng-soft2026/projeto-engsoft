import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PRISMA_DIR = join(import.meta.dirname, "../../prisma");
const MIGRATIONS_DIR = join(PRISMA_DIR, "migrations");

const RECOMMENDED_INDEXES = [
    {
        table: "reservation",
        columns: ["user_id"],
        query: "reservations of a customer",
    },
    {
        table: "reservation",
        columns: ["check_in", "check_out"],
        query: "reservations overlapping a period",
    },
    {
        table: "reservation",
        columns: ["status"],
        query: "reservations by status",
    },
    {
        table: "room",
        columns: ["unit_id"],
        query: "rooms of a unit (availability, search)",
    },
    { table: "room", columns: ["room_type_id"], query: "rooms of a room type" },
    {
        table: "room",
        columns: ["status"],
        query: "rooms by operational status",
    },
    {
        table: "room_block",
        columns: ["room_id", "start_at", "end_at"],
        query: "room block conflicts (availability)",
    },
    {
        table: "unit_block",
        columns: ["unit_id", "start_at", "end_at"],
        query: "unit block conflicts (availability)",
    },
    {
        table: "address",
        columns: ["city", "state"],
        query: "search by destination",
    },
    {
        table: "payment",
        columns: ["reservation_id"],
        query: "payments of a reservation",
    },
    { table: "payment", columns: ["status"], query: "payments by status" },
    { table: "refund", columns: ["payment_id"], query: "refunds of a payment" },
    {
        table: "refund",
        columns: ["reservation_room_id"],
        query: "refunds of a reserved room",
    },
    {
        table: "review",
        columns: ["reservation_room_id"],
        query: "review of a stay",
    },
    { table: "review", columns: ["user_id"], query: "reviews of a customer" },
    {
        table: "search_impression",
        columns: ["unit_id", "created_at"],
        query: "impressions of a unit (relevance)",
    },
    {
        table: "search_click",
        columns: ["unit_id", "created_at"],
        query: "clicks of a unit (relevance)",
    },
    {
        table: "reservation",
        columns: ["status", "hold_expires_at"],
        query: "expired holds (cleanup job)",
    },
    {
        table: "reservation_room",
        columns: ["room_id"],
        query: "reservation conflicts of a room (DT006)",
    },
    {
        table: "reservation_room_night",
        columns: ["reservation_room_id", "stay_date"],
        isUnique: true,
        query: "one night per reserved room",
    },
    {
        table: "stripe_webhook_event",
        columns: ["stripe_event_id"],
        isUnique: true,
        query: "webhook idempotency",
    },
    {
        table: "hotel_acceptance",
        columns: ["hotel_id", "acceptance_type_id"],
        query: "acceptances of a hotel",
    },
    {
        table: "promotion",
        columns: ["is_active", "valid_from", "valid_until"],
        query: "active promotions in a period",
    },
    {
        table: "audit_log",
        columns: ["entity_type", "entity_id", "created_at"],
        query: "history of an entity",
    },
    {
        table: "audit_log",
        columns: ["user_id", "created_at"],
        query: "actions of an actor",
    },
];

const PENDING_TABLES = ["payment", "refund", "stripe_webhook_event"];
const PENDING_TABLES = ["refund", "promotion"];
const PENDING_TABLES = ["promotion"];

const TABLE_INDEX_PATTERN = /^\s+(UNIQUE )?INDEX `\w+`\(([^)]*)\)/gm;
const STANDALONE_INDEX_PATTERN =
    /CREATE (UNIQUE )?INDEX `\w+` ON `(\w+)`\(([^)]*)\)/g;
const CREATE_TABLE_PATTERN = /CREATE TABLE `(\w+)` \(([\s\S]*?)\n\) /g;

function readAllMigrationsSql() {
    return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(MIGRATIONS_DIR, entry.name, "migration.sql"))
        .filter((path) => existsSync(path))
        .map((path) => readFileSync(path, "utf8"))
        .join("\n");
}

function parseColumns(list) {
    return list.split(",").map((column) => column.trim().replaceAll("`", ""));
}

function collectIndexes(sql) {
    const indexes = [];
    for (const [, table, body] of sql.matchAll(CREATE_TABLE_PATTERN)) {
        for (const [, unique, columns] of body.matchAll(TABLE_INDEX_PATTERN)) {
            indexes.push({
                table,
                columns: parseColumns(columns),
                isUnique: Boolean(unique),
            });
        }
        const primaryKey = body.match(/PRIMARY KEY \(([^)]*)\)/);
        if (primaryKey) {
            indexes.push({
                table,
                columns: parseColumns(primaryKey[1]),
                isUnique: true,
            });
        }
    }
    for (const [, unique, table, columns] of sql.matchAll(
        STANDALONE_INDEX_PATTERN,
    )) {
        indexes.push({
            table,
            columns: parseColumns(columns),
            isUnique: Boolean(unique),
        });
    }
    return indexes;
}

function startsWithColumns(index, columns) {
    return columns.every(
        (column, position) => index.columns[position] === column,
    );
}

function isCoveredBy(recommended, index) {
    if (index.table !== recommended.table) {
        return false;
    }
    if (recommended.isUnique) {
        return (
            index.isUnique &&
            index.columns.join() === recommended.columns.join()
        );
    }
    return startsWithColumns(index, recommended.columns);
}

const sql = readAllMigrationsSql();
const indexes = collectIndexes(sql);
const createdTables = new Set(
    [...sql.matchAll(CREATE_TABLE_PATTERN)].map(([, table]) => table),
);

describe("recommended indexes (doc 25 §27)", () => {
    it("lists every index of doc 25 §27", () => {
        expect(RECOMMENDED_INDEXES).toHaveLength(25);
    });

    it.each(
        RECOMMENDED_INDEXES.filter(
            ({ table }) => !PENDING_TABLES.includes(table),
        ).map((index) => [
            `${index.table}(${index.columns.join(", ")})`,
            index,
        ]),
    )("has %s for the query it serves", (_label, recommended) => {
        expect(indexes.some((index) => isCoveredBy(recommended, index))).toBe(
            true,
        );
    });

    it.each(PENDING_TABLES)(
        "keeps %s pending until its table is created with the §27 indexes",
        (table) => {
            expect(createdTables.has(table)).toBe(false);
        },
    );
});
