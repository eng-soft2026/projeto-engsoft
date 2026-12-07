import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminUsersPage, {
    metadata,
} from "../../../src/app/(admin)/admin/users/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { AdminUserFilterForm } from "../../../src/modules/users/components/admin-user-filter-form.jsx";
import { AdminUserList } from "../../../src/modules/users/components/admin-user-list.jsx";

const { requirePageRole, listUsers } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    listUsers: vi.fn(),
}));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/admin-user-service.js", () => ({
    adminUserService: { listUsers },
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
    return AdminUsersPage({ searchParams: Promise.resolve(query) });
}

describe("AdminUsersPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(ADMIN);
        listUsers.mockResolvedValue({ items: [], total: 0 });
    });

    it("requires an admin and lists the first page without filters", async () => {
        await renderPage({});

        expect(metadata.title).toBe("Usuários | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        expect(listUsers).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("passes the valid filters, page and current admin to the form and list", async () => {
        const items = [{ id: "user-1" }];
        listUsers.mockResolvedValue({ items, total: 41 });
        const filters = { q: "maria", role: USER_ROLES.MANAGER };

        const element = await renderPage({ ...filters, page: "2" });

        expect(listUsers).toHaveBeenCalledWith(ADMIN, {
            ...filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(findElementByType(element, AdminUserFilterForm).props).toEqual({
            filters,
        });
        expect(findElementByType(element, AdminUserList).props).toEqual({
            items,
            filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
            total: 41,
            currentUserId: ADMIN.id,
        });
    });

    it("drops an invalid role filter", async () => {
        await renderPage({ role: "OWNER" });

        expect(listUsers).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });
});
