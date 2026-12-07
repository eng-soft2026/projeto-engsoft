import { describe, expect, it } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../../../src/constants/audit.js";
import {
    ADMIN_AUDIT_PATH,
    buildAdminAuditHref,
    readAdminAuditFilters,
    readAdminAuditQuery,
} from "../../../src/modules/audit/admin-audit-filters.js";

const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const ENTITY_ID = "22222222-2222-4222-8222-222222222222";
const DEFAULT_PAGE_SIZE = 20;

describe("readAdminAuditQuery", () => {
    it("returns no filters and the first page by default", () => {
        expect(readAdminAuditQuery()).toEqual({
            filters: {},
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("maps every valid filter and the page to the service query", () => {
        expect(
            readAdminAuditQuery({
                actor: ACTOR_ID,
                action: AUDIT_ACTIONS.BLOCK,
                entity: AUDIT_ENTITY_TYPES.HOTEL,
                entityId: ENTITY_ID,
                result: AUDIT_RESULTS.FAILURE,
                requestId: "request-1",
                from: "2026-11-01",
                to: "2026-11-30",
                page: "3",
            }),
        ).toEqual({
            filters: {
                actor: ACTOR_ID,
                action: AUDIT_ACTIONS.BLOCK,
                entity: AUDIT_ENTITY_TYPES.HOTEL,
                entityId: ENTITY_ID,
                result: AUDIT_RESULTS.FAILURE,
                requestId: "request-1",
                from: "2026-11-01",
                to: "2026-11-30",
            },
            page: 3,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("ignores empty, invalid and unknown filters and an invalid page", () => {
        expect(
            readAdminAuditQuery({
                actor: "not-a-uuid",
                action: "",
                entity: "ROOM",
                from: "2026-13-01",
                other: "x",
                page: "0",
            }),
        ).toEqual({ filters: {}, page: 1, pageSize: DEFAULT_PAGE_SIZE });
    });

    it("drops the end date when it is before the start date", () => {
        expect(
            readAdminAuditFilters({ from: "2026-11-10", to: "2026-11-09" }),
        ).toEqual({ from: "2026-11-10" });
    });

    it("trims text filters", () => {
        expect(readAdminAuditFilters({ actor: ` ${ACTOR_ID} ` })).toEqual({
            actor: ACTOR_ID,
        });
    });
});

describe("buildAdminAuditHref", () => {
    it("returns the bare path without filters on the first page", () => {
        expect(buildAdminAuditHref()).toBe(ADMIN_AUDIT_PATH);
    });

    it("keeps the filters and adds the page after the first", () => {
        expect(
            buildAdminAuditHref(
                { action: AUDIT_ACTIONS.APPROVE, from: "2026-11-01" },
                2,
            ),
        ).toBe(`${ADMIN_AUDIT_PATH}?action=APPROVE&from=2026-11-01&page=2`);
    });
});
