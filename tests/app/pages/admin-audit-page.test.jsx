import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminAuditPage, {
    metadata,
} from "../../../src/app/(admin)/admin/audit/page.jsx";
import { AUDIT_ACTIONS } from "../../../src/constants/audit.js";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { AdminAuditFilterForm } from "../../../src/modules/audit/components/admin-audit-filter-form.jsx";
import { AdminAuditLogList } from "../../../src/modules/audit/components/admin-audit-log-list.jsx";

const { requirePageRole, listAuditLogs } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    listAuditLogs: vi.fn(),
}));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/admin-audit-log-service.js", () => ({
    adminAuditLogService: { listAuditLogs },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: USER_ROLES.ADMIN });
const DEFAULT_PAGE_SIZE = 20;

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

function renderPage(query) {
    return AdminAuditPage({ searchParams: Promise.resolve(query) });
}

describe("AdminAuditPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(ADMIN);
        listAuditLogs.mockResolvedValue({ items: [], total: 0 });
    });

    it("requires an admin and lists the first page without filters", async () => {
        await renderPage({});

        expect(metadata.title).toBe("Auditoria | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        expect(listAuditLogs).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("passes the valid filters and page to the service, form and list", async () => {
        const items = [{ id: "log-1" }];
        listAuditLogs.mockResolvedValue({ items, total: 41 });
        const filters = { action: AUDIT_ACTIONS.BLOCK, from: "2026-11-01" };

        const element = await renderPage({
            ...filters,
            entity: "ROOM",
            page: "2",
        });

        expect(listAuditLogs).toHaveBeenCalledWith(ADMIN, {
            ...filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(findElementByType(element, AdminAuditFilterForm).props).toEqual({
            filters,
        });
        expect(findElementByType(element, AdminAuditLogList).props).toEqual({
            items,
            filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
            total: 41,
        });
    });
});
