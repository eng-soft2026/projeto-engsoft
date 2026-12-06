import { beforeEach, describe, expect, it } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
} from "../../src/constants/audit.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { transactionRunner } from "../../src/lib/transaction.js";
import { createAuditLogger } from "../../src/modules/audit/audit-logger.js";
import { userRepository } from "../../src/repositories/user-repository.js";
import {
    adminUserService,
    createAdminUserService,
} from "../../src/services/admin-user-service.js";
import { authService } from "../../src/services/auth-service.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import { createAdmin, createUser } from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const REQUEST_CONTEXT = Object.freeze({
    requestId: "integration-request-1",
    ipAddress: "203.0.113.10",
    userAgent: "vitest-integration",
});

function findStoredUser(id) {
    return getPrisma().user.findUnique({ where: { id } });
}

function listAuditRows(userId) {
    return getPrisma().auditLog.findMany({
        where: { entityType: AUDIT_ENTITY_TYPES.USER, entityId: userId },
        orderBy: { createdAt: "asc" },
    });
}

function createServiceWithFailingAudit() {
    return createAdminUserService({
        userRepository,
        transactionRunner,
        auditLogger: createAuditLogger({
            auditLogRepository: {
                create: () => Promise.reject(new Error("audit insert failed")),
            },
        }),
    });
}

describe("admin user management against MySQL", () => {
    let admin;
    let customer;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        admin = await createAdmin();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
    });

    it("deactivates a user, audits it and ends its session (RN118)", async () => {
        const user = await adminUserService.deactivateUser(
            admin,
            customer.id,
            { reason: "Fraude." },
            REQUEST_CONTEXT,
        );

        expect(user).toMatchObject({ id: customer.id, isActive: false });
        expect(user).not.toHaveProperty("cpf");
        expect((await findStoredUser(customer.id)).isActive).toBe(false);
        await expect(
            authService.findActiveUser(customer.id),
        ).resolves.toBeNull();
        const [row] = await listAuditRows(customer.id);
        expect(row).toMatchObject({
            userId: admin.id,
            action: AUDIT_ACTIONS.DEACTIVATE,
            beforeData: { isActive: true },
            afterData: { isActive: false },
            reason: "Fraude.",
            result: "SUCCESS",
            requestId: REQUEST_CONTEXT.requestId,
        });
    });

    it("reactivates a deactivated user with a second audit row", async () => {
        await adminUserService.deactivateUser(admin, customer.id, {
            reason: "Fraude.",
        });

        await adminUserService.reactivateUser(admin, customer.id, {
            reason: "Revisado.",
        });

        expect((await findStoredUser(customer.id)).isActive).toBe(true);
        const rows = await listAuditRows(customer.id);
        expect(rows.map(({ action }) => action)).toEqual([
            AUDIT_ACTIONS.DEACTIVATE,
            AUDIT_ACTIONS.REACTIVATE,
        ]);
    });

    it("refuses an administrator deactivating itself", async () => {
        await expect(
            adminUserService.deactivateUser(admin, admin.id, {
                reason: "Teste.",
            }),
        ).rejects.toMatchObject({ code: "CANNOT_DEACTIVATE_SELF" });

        expect((await findStoredUser(admin.id)).isActive).toBe(true);
        await expect(listAuditRows(admin.id)).resolves.toHaveLength(0);
    });

    it("rolls back the status when the audit insert fails", async () => {
        await expect(
            createServiceWithFailingAudit().deactivateUser(admin, customer.id, {
                reason: "Fraude.",
            }),
        ).rejects.toThrow("audit insert failed");

        expect((await findStoredUser(customer.id)).isActive).toBe(true);
        await expect(listAuditRows(customer.id)).resolves.toHaveLength(0);
    });

    it("lets only one of two parallel deactivations commit", async () => {
        const results = await Promise.allSettled([
            adminUserService.deactivateUser(admin, customer.id, {
                reason: "A.",
            }),
            adminUserService.deactivateUser(admin, customer.id, {
                reason: "B.",
            }),
        ]);

        const rejected = results.filter(({ status }) => status === "rejected");
        expect(rejected).toHaveLength(1);
        expect(rejected[0].reason.code).toBe("INVALID_USER_STATUS");
        await expect(listAuditRows(customer.id)).resolves.toHaveLength(1);
    });

    it("lists users filtered by role and search", async () => {
        const manager = await createUser({
            role: USER_ROLES.MANAGER,
            name: "Gestora Busca",
        });

        const result = await adminUserService.listUsers(admin, {
            role: USER_ROLES.MANAGER,
            q: "busca",
        });

        expect(result.total).toBe(1);
        expect(result.items.map(({ id }) => id)).toEqual([manager.id]);
        expect(result.items[0]).not.toHaveProperty("cpf");
    });
});
