import { getPrisma } from "../../src/lib/prisma.js";
import { loadTestEnvironment } from "../../tests/integration/helpers/test-environment.js";

function getE2ePrisma() {
    Object.assign(process.env, loadTestEnvironment());
    return getPrisma();
}

export function listAuditEntries({ entityType, entityId }) {
    return getE2ePrisma().auditLog.findMany({
        where: { entityType, entityId },
        select: {
            action: true,
            reason: true,
            result: true,
            beforeData: true,
            afterData: true,
            user: { select: { email: true } },
        },
        orderBy: { createdAt: "asc" },
    });
}

export async function disconnectE2eDatabase() {
    if (!globalThis.prismaClient) {
        return;
    }
    await globalThis.prismaClient.$disconnect();
    globalThis.prismaClient = undefined;
}
