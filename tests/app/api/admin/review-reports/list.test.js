import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../../src/app/api/admin/review-reports/route.js";
import { ForbiddenError } from "../../../../../src/lib/errors.js";

const { requireRole, listReports } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    listReports: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-review-report-service.js", () => ({
    adminReviewReportService: { listReports },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });

const REPORTS = Object.freeze([
    { id: "report-1", reviewId: "review-1", status: "PENDING" },
]);

function createGetRequest(query = "") {
    return new Request(`http://localhost/api/admin/review-reports${query}`);
}

describe("GET /api/admin/review-reports", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        listReports.mockResolvedValue({
            items: REPORTS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
    });

    it("lists the pending reports by default for the administrator", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({
            items: REPORTS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(listReports).toHaveBeenCalledWith(ADMIN, {
            status: "PENDING",
            page: 1,
            pageSize: 20,
        });
    });

    it("passes the status and the page", async () => {
        await GET(createGetRequest("?status=ACCEPTED&page=2&pageSize=5"));

        expect(listReports).toHaveBeenCalledWith(ADMIN, {
            status: "ACCEPTED",
            page: 2,
            pageSize: 5,
        });
    });

    it("returns 400 for an unknown status", async () => {
        const response = await GET(createGetRequest("?status=OPEN"));

        expect(response.status).toBe(400);
        expect(listReports).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(403);
        expect(listReports).not.toHaveBeenCalled();
    });
});
