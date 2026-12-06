import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../../src/app/api/admin/users/route.js";
import { ForbiddenError } from "../../../../../src/lib/errors.js";

const { requireRole, listUsers } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    listUsers: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-user-service.js", () => ({
    adminUserService: { listUsers },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });

const USERS = Object.freeze([
    {
        id: "user-1",
        name: "Maria Silva",
        email: "maria@example.com",
        role: "MANAGER",
        isActive: true,
    },
]);

function createGetRequest(query = "") {
    return new Request(`http://localhost/api/admin/users${query}`);
}

describe("GET /api/admin/users", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        listUsers.mockResolvedValue({
            items: USERS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
    });

    it("lists the users for the administrator", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect((await response.json()).data.items).toEqual(USERS);
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(listUsers).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: 20,
        });
    });

    it("passes the role, the trimmed search and the page", async () => {
        await GET(
            createGetRequest("?role=MANAGER&q=%20maria%20&page=2&pageSize=5"),
        );

        expect(listUsers).toHaveBeenCalledWith(ADMIN, {
            role: "MANAGER",
            q: "maria",
            page: 2,
            pageSize: 5,
        });
    });

    it("ignores an empty search", async () => {
        await GET(createGetRequest("?q=%20%20"));

        expect(listUsers.mock.calls[0][1].q).toBeUndefined();
    });

    it("returns 400 for an unknown role", async () => {
        const response = await GET(createGetRequest("?role=OWNER"));

        expect(response.status).toBe(400);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("returns 400 for a search longer than 100 characters", async () => {
        const response = await GET(createGetRequest(`?q=${"a".repeat(101)}`));

        expect(response.status).toBe(400);
        expect(listUsers).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(403);
        expect(listUsers).not.toHaveBeenCalled();
    });
});
