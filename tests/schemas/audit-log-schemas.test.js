import { describe, expect, it } from "vitest";
import { listAuditLogsQuerySchema } from "../../src/schemas/audit-log-schemas.js";

const ACTOR_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";

describe("listAuditLogsQuerySchema", () => {
    it("applies the default page without filters", () => {
        expect(listAuditLogsQuerySchema.parse({})).toEqual({
            page: 1,
            pageSize: 20,
        });
    });

    it("accepts every filter", () => {
        const query = {
            actor: ACTOR_ID,
            action: "BLOCK",
            entity: "HOTEL",
            entityId: ACTOR_ID,
            result: "FAILURE",
            requestId: "req-123",
            from: "2026-12-01",
            to: "2026-12-01",
            page: "2",
            pageSize: "5",
        };

        expect(listAuditLogsQuerySchema.parse(query)).toEqual({
            ...query,
            page: 2,
            pageSize: 5,
        });
    });

    it("accepts a single period bound", () => {
        expect(
            listAuditLogsQuerySchema.parse({ from: "2026-12-01" }).from,
        ).toBe("2026-12-01");
    });

    it.each([
        ["actor", { actor: "admin-1" }],
        ["action", { action: "PUBLISH" }],
        ["entity", { entity: "ROOM" }],
        ["entityId", { entityId: "123" }],
        ["result", { result: "OK" }],
        ["requestId", { requestId: "a b" }],
        ["from", { from: "2026-02-30" }],
        ["to", { to: "01/12/2026" }],
    ])("rejects an invalid %s", (_field, query) => {
        expect(listAuditLogsQuerySchema.safeParse(query).success).toBe(false);
    });

    it("rejects an end date before the start date", () => {
        const parsed = listAuditLogsQuerySchema.safeParse({
            from: "2026-12-02",
            to: "2026-12-01",
        });

        expect(parsed.success).toBe(false);
        expect(parsed.error.issues[0].path).toEqual(["to"]);
    });
});
