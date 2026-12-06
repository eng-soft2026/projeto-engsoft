import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getPrisma } from "../src/lib/prisma.js";

const ROOT = join(import.meta.dirname, "..");
const LOCAL_USER_SQL = join(ROOT, "docker/mysql/init/01-create-app-user.sql");
const GRANTS_SQL = join(ROOT, "prisma/ops/grant-app-user.sql");

function splitSqlStatements(sql) {
    return sql
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .split(";")
        .map((statement) => statement.trim())
        .filter(Boolean);
}

async function applyFile(prisma, path) {
    for (const statement of splitSqlStatements(readFileSync(path, "utf8"))) {
        await prisma.$executeRawUnsafe(statement);
    }
}

const shouldCreateLocalUser = process.argv.includes("--local");
const prisma = getPrisma();

try {
    if (shouldCreateLocalUser) {
        await applyFile(prisma, LOCAL_USER_SQL);
    }
    await applyFile(prisma, GRANTS_SQL);
    console.log("Application user grants applied.");
} catch (error) {
    console.error(
        `Failed to apply grants: ${String(error?.message ?? error).slice(0, 300)}`,
    );
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
