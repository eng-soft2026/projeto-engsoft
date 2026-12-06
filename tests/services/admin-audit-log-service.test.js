import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "../../src/lib/errors.js";
import {
    buildAuditLogFilters,
    createAdminAuditLogService,
} from "../../src/services/admin-audit-log-service.js";

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const ACTOR_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";
const ENTITY_ID = "0d2f6a8e-1b3c-4d5e-8f70-9a1b2c3d4e5f";

function buildRow(overrides = {}) {
    return {
        id: "audit-1",
        action: "BLOCK",
        entityType: "HOTEL",
        entityId: ENTITY_ID,
        beforeData: { status: "PUBLISHED" },
        afterData: { status: "BLOCKED" },
        reason: "Fraude.",
        result: "SUCCESS",
        requestId: "req-1",
        ipAddress: "203.0.113.7",
        userAgent: "Mozilla/5.0",
        createdAt: new Date("2026-12-01T12:00:00Z"),
        user: { id: ACTOR_ID, name: "Ana Admin", email: "ana@example.com" },
        ...overrides,
    };
}

function createWorld(rows = [buildRow()], total = 21) {
    const auditLogRepository = {
        listForAdmin: vi.fn().mockResolvedValue(rows),
        countForAdmin: vi.fn().mockResolvedValue(total),
        create: vi.fn(),
    };
    const service = createAdminAuditLogService({ auditLogRepository });
    return { service, auditLogRepository };
}

describe("buildAuditLogFilters", () => {
    it("maps the query names to repository filters", () => {
        expect(
            buildAuditLogFilters({
                actor: ACTOR_ID,
                action: "BLOCK",
                entity: "HOTEL",
                entityId: ENTITY_ID,
                result: "FAILURE",
                requestId: "req-1",
            }),
        ).toEqual({
            userId: ACTOR_ID,
            action: "BLOCK",
            entityType: "HOTEL",
            entityId: ENTITY_ID,
            result: "FAILURE",
            requestId: "req-1",
            createdFrom: undefined,
            createdBefore: undefined,
        });
    });

    it("turns inclusive calendar days into America/Sao_Paulo instants", () => {
        const filters = buildAuditLogFilters({
            from: "2026-12-01",
            to: "2026-12-31",
        });

        expect(filters.createdFrom).toEqual(
            new Date("2026-12-01T03:00:00.000Z"),
        );
        expect(filters.createdBefore).toEqual(
            new Date("2027-01-01T03:00:00.000Z"),
        );
    });

    it("accepts an open-ended period", () => {
        expect(buildAuditLogFilters({ to: "2026-02-28" })).toMatchObject({
            createdFrom: undefined,
            createdBefore: new Date("2026-03-01T03:00:00.000Z"),
        });
    });
});

describe("adminAuditLogService.listAuditLogs", () => {
    it("lists a page with the actor and the total", async () => {
        const { service, auditLogRepository } = createWorld();

        const result = await service.listAuditLogs(ADMIN, {
            action: "BLOCK",
            page: 3,
            pageSize: 10,
        });

        expect(result).toMatchObject({ page: 3, pageSize: 10, total: 21 });
        expect(result.items[0]).not.toHaveProperty("user");
        expect(result.items[0].actor).toEqual({
            id: ACTOR_ID,
            name: "Ana Admin",
            email: "ana@example.com",
        });
        expect(auditLogRepository.listForAdmin).toHaveBeenCalledWith(
            expect.objectContaining({ action: "BLOCK", skip: 20, take: 10 }),
        );
        expect(auditLogRepository.countForAdmin).toHaveBeenCalledWith(
            expect.objectContaining({ action: "BLOCK" }),
        );
        expect(
            auditLogRepository.countForAdmin.mock.calls[0][0],
        ).not.toHaveProperty("skip");
    });

    it("returns a null actor for system rows", async () => {
        const { service } = createWorld([buildRow({ user: null })], 1);

        const result = await service.listAuditLogs(ADMIN);

        expect(result.items[0].actor).toBeNull();
        expect(result).toMatchObject({ page: 1, pageSize: 20 });
    });

    it("never writes to the audit log", async () => {
        const { service, auditLogRepository } = createWorld();

        await service.listAuditLogs(ADMIN, {});

        expect(auditLogRepository.create).not.toHaveBeenCalled();
    });

    it("refuses a user that is not an administrator", async () => {
        const { service, auditLogRepository } = createWorld();

        await expect(service.listAuditLogs(MANAGER, {})).rejects.toThrow(
            ForbiddenError,
        );
        expect(auditLogRepository.listForAdmin).not.toHaveBeenCalled();
    });
});
