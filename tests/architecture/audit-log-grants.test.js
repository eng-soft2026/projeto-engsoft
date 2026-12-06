import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    parsePrismaModels,
    readPrismaSchema,
} from "../helpers/prisma-schema.js";

const GRANTS_PATH = join(
    import.meta.dirname,
    "../../prisma/ops/grant-app-user.sql",
);
const APP_USER = "'hotel_app'@'%'";
const AUDIT_LOG_PRIVILEGES = ["SELECT", "INSERT"];
const CRUD_PRIVILEGES = ["SELECT", "INSERT", "UPDATE", "DELETE"];
const RESET_STATEMENT = `REVOKE ALL PRIVILEGES, GRANT OPTION FROM ${APP_USER}`;
const GRANT_PATTERN = /^GRANT ([A-Z, ]+) ON `(\w+)` TO (.+)$/;

function readStatements() {
    return readFileSync(GRANTS_PATH, "utf8")
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .split(";")
        .map((statement) => statement.trim().replace(/\s+/g, " "))
        .filter(Boolean);
}

function parseGrants(statements) {
    return statements
        .filter((statement) => statement.startsWith("GRANT "))
        .map((statement) => {
            const match = statement.match(GRANT_PATTERN);
            if (!match) {
                return {
                    statement,
                    table: null,
                    privileges: [],
                    grantee: null,
                };
            }
            const [, privileges, table, grantee] = match;
            return {
                statement,
                table,
                privileges: privileges.split(",").map((value) => value.trim()),
                grantee,
            };
        });
}

function readSchemaTables() {
    return parsePrismaModels(readPrismaSchema())
        .map((model) => model.mapName)
        .filter(Boolean)
        .sort();
}

const statements = readStatements();
const grants = parseGrants(statements);

describe("application database grants (DB-20, DT022, RNF034)", () => {
    it("starts by revoking everything so the script is idempotent", () => {
        expect(statements[0]).toBe(RESET_STATEMENT);
    });

    it("contains only the reset and table-level grants", () => {
        const others = statements
            .slice(1)
            .filter((statement) => !statement.startsWith("GRANT "));
        expect(others).toEqual([]);
        expect(grants.filter((grant) => grant.table === null)).toEqual([]);
    });

    it("grants only to the application user", () => {
        expect(new Set(grants.map((grant) => grant.grantee))).toEqual(
            new Set([APP_USER]),
        );
    });

    it("grants only SELECT and INSERT on audit_log", () => {
        const auditLogGrants = grants.filter(
            (grant) => grant.table === "audit_log",
        );
        expect(auditLogGrants).toHaveLength(1);
        expect(auditLogGrants[0].privileges).toEqual(AUDIT_LOG_PRIVILEGES);
    });

    it("grants CRUD and nothing else on every other table", () => {
        const others = grants.filter((grant) => grant.table !== "audit_log");
        for (const grant of others) {
            expect(grant.privileges, grant.table).toEqual(CRUD_PRIVILEGES);
        }
    });

    it("covers every table of the Prisma schema once and nothing more", () => {
        const tables = grants.map((grant) => grant.table);
        expect(tables).toHaveLength(new Set(tables).size);
        expect([...tables].sort()).toEqual(readSchemaTables());
    });

    it("never grants on the migrations table, wildcards or DDL", () => {
        const text = grants.map((grant) => grant.statement).join("\n");
        expect(text).not.toMatch(/_prisma_migrations|\*|\bALL\b|GRANT OPTION/);
        expect(text).not.toMatch(
            /\b(CREATE|ALTER|DROP|INDEX|REFERENCES|TRIGGER)\b/,
        );
    });

    it("keeps credentials out of the grants file", () => {
        expect(statements.join("\n")).not.toMatch(
            /IDENTIFIED|CREATE USER|SET PASSWORD/i,
        );
    });
});
