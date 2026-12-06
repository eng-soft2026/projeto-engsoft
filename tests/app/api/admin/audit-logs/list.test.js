import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../../src/app/api/admin/audit-logs/route.js";
import {
    ForbiddenError,
    UnauthorizedError,
} from "../../../../../src/lib/errors.js";

const { requireRole, listAuditLogs } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    listAuditLogs: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-audit-log-service.js", () => ({
    adminAuditLogService: { listAuditLogs },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const ACTOR_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";

const AUDIT_LOGS = Object.freeze([
    {
        id: "audit-1",
        action: "BLOCK",
        entityType: "HOTEL",
        entityId: ACTOR_ID,
        reason: "Fraude.",
        result: "SUCCESS",
        actor: { id: ACTOR_ID, name: "Ana Admin", email: "ana@example.com" },
    },
]);

function createGetRequest(query = "") {
    return new Request(`http://localhost/api/admin/audit-logs${query}`);
}

describe("GET /api/admin/audit-logs", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        listAuditLogs.mockResolvedValue({
            items: AUDIT_LOGS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
    });

    it("lists the audit log for the administrator", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({
            items: AUDIT_LOGS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(listAuditLogs).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: 20,
        });
    });

    it("passes the filters and the page", async () => {
        await GET(
            createGetRequest(
                `?actor=${ACTOR_ID}&action=BLOCK&entity=HOTEL&from=2026-12-01&to=2026-12-31&page=2&pageSize=5`,
            ),
        );

        expect(listAuditLogs).toHaveBeenCalledWith(ADMIN, {
            actor: ACTOR_ID,
            action: "BLOCK",
            entity: "HOTEL",
            from: "2026-12-01",
            to: "2026-12-31",
            page: 2,
            pageSize: 5,
        });
    });

    it.each([
        ["an unknown action", "?action=PUBLISH"],
        ["an invalid actor", "?actor=admin-1"],
        ["an inverted period", "?from=2026-12-02&to=2026-12-01"],
    ])("returns 400 for %s", async (_label, query) => {
        const response = await GET(createGetRequest(query));

        expect(response.status).toBe(400);
        expect(listAuditLogs).not.toHaveBeenCalled();
    });

    it("returns 401 without a session", async () => {
        requireRole.mockRejectedValueOnce(
            new UnauthorizedError("Não autenticado."),
        );

        const response = await GET(createGetRequest());

        expect(response.status).toBe(401);
        expect(listAuditLogs).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(403);
        expect(listAuditLogs).not.toHaveBeenCalled();
    });
});
