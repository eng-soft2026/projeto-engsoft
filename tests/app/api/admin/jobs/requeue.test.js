import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../../src/app/api/admin/jobs/[id]/requeue/route.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
} from "../../../../../src/lib/errors.js";
import {
    createJsonRequest,
    createRouteContext,
} from "../../../../helpers/http.js";

const { requireRole, requeueJob } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    requeueJob: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-job-service.js", () => ({
    adminJobService: { requeueJob },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const JOB_ID = "11111111-1111-4111-8111-111111111111";

const REQUEST_HEADERS = Object.freeze({
    "x-request-id": "req-1",
    "x-forwarded-for": "203.0.113.7, 10.0.0.1",
    "user-agent": "Mozilla/5.0",
});

const EXPECTED_CONTEXT = Object.freeze({
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

function createRequeueRequest(body) {
    return createJsonRequest(
        `http://localhost/api/admin/jobs/${JOB_ID}/requeue`,
        "POST",
        body,
        REQUEST_HEADERS,
    );
}

describe("POST /api/admin/jobs/:id/requeue", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        requeueJob.mockResolvedValue({
            job: { id: JOB_ID, status: "PENDING", attempts: 0 },
        });
    });

    it("requeues the job as the administrator with the audit context", async () => {
        const response = await POST(
            createRequeueRequest({ reason: "  SMTP voltou.  " }),
            createRouteContext(JOB_ID),
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            success: true,
            data: { job: { id: JOB_ID, status: "PENDING", attempts: 0 } },
        });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(requeueJob).toHaveBeenCalledWith(
            ADMIN,
            JOB_ID,
            { reason: "SMTP voltou." },
            EXPECTED_CONTEXT,
        );
    });

    it.each([undefined, "", "   "])(
        "returns 400 when the reason is %j (RN108)",
        async (reason) => {
            const response = await POST(
                createRequeueRequest({ reason }),
                createRouteContext(JOB_ID),
            );

            expect(response.status).toBe(400);
            expect(requeueJob).not.toHaveBeenCalled();
        },
    );

    it("returns 400 for an id that is not a UUID", async () => {
        const response = await POST(
            createRequeueRequest({ reason: "Motivo." }),
            createRouteContext("job-1"),
        );

        expect(response.status).toBe(400);
        expect(requeueJob).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await POST(
            createRequeueRequest({ reason: "Motivo." }),
            createRouteContext(JOB_ID),
        );

        expect(response.status).toBe(403);
        expect(requeueJob).not.toHaveBeenCalled();
    });

    it("returns 409 when the job is not dead-lettered", async () => {
        requeueJob.mockRejectedValueOnce(
            new ConflictError(
                ERROR_CODES.JOB_NOT_DEAD_LETTERED,
                "Somente jobs com falha definitiva podem ser reenfileirados.",
            ),
        );

        const response = await POST(
            createRequeueRequest({ reason: "Motivo." }),
            createRouteContext(JOB_ID),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "JOB_NOT_DEAD_LETTERED",
        );
    });
});
