import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../../src/constants/audit.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { auditLogRepository } from "../../src/repositories/audit-log-repository.js";
import { adminAuditLogService } from "../../src/services/admin-audit-log-service.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import { createAdmin } from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const HOTEL_ID = randomUUID();
const RESERVATION_ID = randomUUID();

function insertAuditRow(overrides) {
    return auditLogRepository.create({
        userId: null,
        action: AUDIT_ACTIONS.UPDATE,
        entityType: AUDIT_ENTITY_TYPES.HOTEL,
        entityId: HOTEL_ID,
        beforeData: { status: "UNDER_REVIEW" },
        afterData: { status: "PUBLISHED" },
        reason: "Motivo de teste.",
        result: AUDIT_RESULTS.SUCCESS,
        requestId: null,
        ipAddress: null,
        userAgent: null,
        ...overrides,
    });
}

describe("admin audit log query against MySQL", () => {
    let admin;
    let blockRow;
    let reservationRow;
    let systemRow;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        admin = await createAdmin();
        blockRow = await insertAuditRow({
            userId: admin.id,
            action: AUDIT_ACTIONS.BLOCK,
            requestId: "integration-request-1",
            createdAt: new Date("2026-12-01T02:59:00.000Z"),
        });
        reservationRow = await insertAuditRow({
            userId: admin.id,
            entityType: AUDIT_ENTITY_TYPES.RESERVATION,
            entityId: RESERVATION_ID,
            createdAt: new Date("2026-12-01T03:00:00.000Z"),
        });
        systemRow = await insertAuditRow({
            createdAt: new Date("2026-12-02T02:59:59.000Z"),
        });
    });

    it("lists every row, newest first, with the actor and no password hash", async () => {
        const page = await adminAuditLogService.listAuditLogs(admin, {});

        expect(page.total).toBe(3);
        expect(page.items.map((item) => item.id)).toEqual([
            systemRow.id,
            reservationRow.id,
            blockRow.id,
        ]);
        expect(page.items[0].actor).toBeNull();
        expect(page.items[1].actor).toEqual({
            id: admin.id,
            name: admin.name,
            email: admin.email,
        });
        expect(JSON.stringify(page.items)).not.toContain("passwordHash");
    });

    it("filters by actor, action, entity, entity id and request id", async () => {
        const byActor = await adminAuditLogService.listAuditLogs(admin, {
            actor: admin.id,
        });
        const byAction = await adminAuditLogService.listAuditLogs(admin, {
            action: AUDIT_ACTIONS.BLOCK,
        });
        const byEntity = await adminAuditLogService.listAuditLogs(admin, {
            entity: AUDIT_ENTITY_TYPES.RESERVATION,
            entityId: RESERVATION_ID,
        });
        const byRequest = await adminAuditLogService.listAuditLogs(admin, {
            requestId: "integration-request-1",
        });

        expect(byActor.total).toBe(2);
        expect(byAction.items.map((item) => item.id)).toEqual([blockRow.id]);
        expect(byEntity.items.map((item) => item.id)).toEqual([
            reservationRow.id,
        ]);
        expect(byRequest.items.map((item) => item.id)).toEqual([blockRow.id]);
    });

    it("filters by calendar days in America/Sao_Paulo", async () => {
        const page = await adminAuditLogService.listAuditLogs(admin, {
            from: "2026-12-01",
            to: "2026-12-01",
        });

        expect(page.items.map((item) => item.id)).toEqual([
            systemRow.id,
            reservationRow.id,
        ]);
    });

    it("paginates and leaves the rows untouched", async () => {
        const page = await adminAuditLogService.listAuditLogs(admin, {
            page: 2,
            pageSize: 2,
        });

        expect(page).toMatchObject({ page: 2, pageSize: 2, total: 3 });
        expect(page.items.map((item) => item.id)).toEqual([blockRow.id]);
        expect(await getPrisma().auditLog.count()).toBe(3);
    });
});
