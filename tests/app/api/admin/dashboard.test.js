import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/admin/dashboard/route.js";
import { ForbiddenError } from "../../../../src/lib/errors.js";

const { requireRole, getDashboard } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    getDashboard: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/admin-dashboard-service.js", () => ({
    adminDashboardService: { getDashboard },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });

const DASHBOARD = Object.freeze({
    users: {
        period: { from: "2026-11-06", to: "2026-12-06" },
        newCustomers: 3,
        newManagers: 1,
    },
    hotels: { underReview: 2, published: 5, blocked: 1 },
    reviewReports: { pending: 0 },
    overbooking: {
        period: { from: "2026-12-06", to: "2027-01-05" },
        alerts: [],
    },
});

function createGetRequest() {
    return new Request("http://localhost/api/admin/dashboard");
}

describe("GET /api/admin/dashboard", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        getDashboard.mockResolvedValue(DASHBOARD);
    });

    it("returns the admin dashboard", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            success: true,
            data: DASHBOARD,
        });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    });

    it.each(["MANAGER", "CUSTOMER"])(
        "answers 403 to a %s without reading the dashboard",
        async () => {
            requireRole.mockRejectedValue(new ForbiddenError());

            const response = await GET(createGetRequest());

            expect(response.status).toBe(403);
            expect(getDashboard).not.toHaveBeenCalled();
        },
    );
});
