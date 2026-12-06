import { getPrisma } from "../lib/prisma.js";

export const ADMIN_AUDIT_LOG_FIELDS = Object.freeze({
    id: true,
    action: true,
    entityType: true,
    entityId: true,
    beforeData: true,
    afterData: true,
    reason: true,
    result: true,
    requestId: true,
    ipAddress: true,
    userAgent: true,
    createdAt: true,
    user: { select: { id: true, name: true, email: true } },
});

function toCreateData({ beforeData, afterData, ...entry }) {
    return {
        ...entry,
        beforeData: beforeData ?? undefined,
        afterData: afterData ?? undefined,
    };
}

function buildCreatedAtWhere({ createdFrom, createdBefore }) {
    if (!createdFrom && !createdBefore) {
        return {};
    }
    return {
        createdAt: {
            ...(createdFrom && { gte: createdFrom }),
            ...(createdBefore && { lt: createdBefore }),
        },
    };
}

function buildAdminListWhere({
    userId,
    action,
    entityType,
    entityId,
    result,
    requestId,
    createdFrom,
    createdBefore,
} = {}) {
    return {
        ...(userId && { userId }),
        ...(action && { action }),
        ...(entityType && { entityType }),
        ...(entityId && { entityId }),
        ...(result && { result }),
        ...(requestId && { requestId }),
        ...buildCreatedAtWhere({ createdFrom, createdBefore }),
    };
}

export function createAuditLogRepository(getClient = getPrisma) {
    return Object.freeze({
        create(entry, client = getClient()) {
            return client.auditLog.create({
                data: toCreateData(entry),
                select: { id: true },
            });
        },

        listForAdmin({ skip, take, ...filters } = {}, client = getClient()) {
            return client.auditLog.findMany({
                where: buildAdminListWhere(filters),
                select: ADMIN_AUDIT_LOG_FIELDS,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                ...(skip !== undefined && { skip }),
                ...(take !== undefined && { take }),
            });
        },

        countForAdmin(filters = {}, client = getClient()) {
            return client.auditLog.count({
                where: buildAdminListWhere(filters),
            });
        },
    });
}

export const auditLogRepository = createAuditLogRepository();
