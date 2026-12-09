import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../../src/app/api/admin/jobs/route.js";
import { ForbiddenError } from "../../../../../src/lib/errors.js";

const { requireRole, listJobs } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    listJobs: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-job-service.js", () => ({
    adminJobService: { listJobs },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });

const JOBS = Object.freeze([
    { id: "job-1", type: "email.send", status: "DEAD_LETTERED" },
]);

function createGetRequest(query = "") {
    return new Request(`http://localhost/api/admin/jobs${query}`);
}

describe("GET /api/admin/jobs", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        listJobs.mockResolvedValue({
            items: JOBS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
    });

    it("lists the failed jobs by default for the administrator", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({
            items: JOBS,
            page: 1,
            pageSize: 20,
            total: 1,
        });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(listJobs).toHaveBeenCalledWith(ADMIN, {
            status: "failed",
            page: 1,
            pageSize: 20,
        });
    });

    it("passes the status, the type and the page", async () => {
        await GET(
            createGetRequest(
                "?status=retrying&type=email.send&page=2&pageSize=5",
            ),
        );

        expect(listJobs).toHaveBeenCalledWith(ADMIN, {
            status: "retrying",
            type: "email.send",
            page: 2,
            pageSize: 5,
        });
    });

    it.each(["?status=DEAD_LETTERED", "?type=unknown.queue"])(
        "returns 400 for %s",
        async (query) => {
            const response = await GET(createGetRequest(query));

            expect(response.status).toBe(400);
            expect(listJobs).not.toHaveBeenCalled();
        },
    );

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(403);
        expect(listJobs).not.toHaveBeenCalled();
    });
});
