import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAuditLogRepository } from "../../src/repositories/audit-log-repository.js";

const ENTRY = Object.freeze({
    userId: "admin-1",
    action: "APPROVE",
    entityType: "HOTEL",
    entityId: "hotel-1",
    beforeData: { status: "UNDER_REVIEW" },
    afterData: { status: "PUBLISHED" },
    reason: "Documentos conferidos.",
    result: "SUCCESS",
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

function createFakePrisma() {
    return {
        auditLog: {
            create: vi.fn(async () => ({ id: "audit-1" })),
            findMany: vi.fn(async () => []),
            count: vi.fn(async () => 0),
        },
    };
}

describe("auditLogRepository", () => {
    let prisma;
    let repository;

    beforeEach(() => {
        prisma = createFakePrisma();
        repository = createAuditLogRepository(() => prisma);
    });

    it("is append-only: create is the only write (RN107, DT022)", () => {
        expect(Object.keys(repository)).toEqual([
            "create",
            "listForAdmin",
            "countForAdmin",
        ]);
    });

    it("listForAdmin filters, orders newest first and paginates", async () => {
        const createdFrom = new Date("2026-12-01T03:00:00.000Z");
        const createdBefore = new Date("2026-12-02T03:00:00.000Z");

        await repository.listForAdmin({
            userId: "admin-1",
            action: "BLOCK",
            entityType: "HOTEL",
            entityId: "hotel-1",
            result: "SUCCESS",
            requestId: "req-1",
            createdFrom,
            createdBefore,
            skip: 20,
            take: 10,
        });

        expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    userId: "admin-1",
                    action: "BLOCK",
                    entityType: "HOTEL",
                    entityId: "hotel-1",
                    result: "SUCCESS",
                    requestId: "req-1",
                    createdAt: { gte: createdFrom, lt: createdBefore },
                },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: 20,
                take: 10,
            }),
        );
        const [{ select }] = prisma.auditLog.findMany.mock.calls[0];
        expect(select.user).toEqual({
            select: { id: true, name: true, email: true },
        });
    });

    it("listForAdmin without filters sends an empty where", async () => {
        await repository.listForAdmin();

        expect(prisma.auditLog.findMany.mock.calls[0][0]).toMatchObject({
            where: {},
        });
        expect(prisma.auditLog.findMany.mock.calls[0][0]).not.toHaveProperty(
            "skip",
        );
    });

    it("countForAdmin accepts an open-ended period", async () => {
        const createdBefore = new Date("2026-12-02T03:00:00.000Z");

        await repository.countForAdmin({ createdBefore });

        expect(prisma.auditLog.count).toHaveBeenCalledWith({
            where: { createdAt: { lt: createdBefore } },
        });
    });

    it("is frozen, so no update or delete can be attached at runtime", () => {
        expect(Object.isFrozen(repository)).toBe(true);
    });

    it("create stores the entry and returns only the id", async () => {
        await expect(repository.create(ENTRY)).resolves.toEqual({
            id: "audit-1",
        });

        expect(prisma.auditLog.create).toHaveBeenCalledWith({
            data: ENTRY,
            select: { id: true },
        });
    });

    it("omits absent JSON snapshots instead of sending null", async () => {
        await repository.create({
            ...ENTRY,
            beforeData: null,
            afterData: undefined,
        });

        const [{ data }] = prisma.auditLog.create.mock.calls[0];
        expect(data.beforeData).toBeUndefined();
        expect(data.afterData).toBeUndefined();
    });

    it("uses the transaction client when one is given", async () => {
        const getClient = vi.fn(() => prisma);
        const transactionClient = createFakePrisma();

        await createAuditLogRepository(getClient).create(
            ENTRY,
            transactionClient,
        );

        expect(transactionClient.auditLog.create).toHaveBeenCalledTimes(1);
        expect(getClient).not.toHaveBeenCalled();
    });

    it("resolves the client only when a method runs", () => {
        const getClient = vi.fn(() => prisma);

        createAuditLogRepository(getClient);

        expect(getClient).not.toHaveBeenCalled();
    });
});
