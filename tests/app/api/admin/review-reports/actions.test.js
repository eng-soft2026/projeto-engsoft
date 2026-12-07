import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as accept } from "../../../../../src/app/api/admin/review-reports/[id]/accept/route.js";
import { POST as reject } from "../../../../../src/app/api/admin/review-reports/[id]/reject/route.js";
import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
} from "../../../../../src/lib/errors.js";
import {
    createJsonRequest,
    createRouteContext,
} from "../../../../helpers/http.js";

const { requireRole, acceptReport, rejectReport } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    acceptReport: vi.fn(),
    rejectReport: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-review-report-service.js", () => ({
    adminReviewReportService: { acceptReport, rejectReport },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const REPORT_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";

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

const ROUTES = [
    { name: "accept", handler: accept, service: acceptReport },
    { name: "reject", handler: reject, service: rejectReport },
];

function createActionRequest(name, body) {
    return createJsonRequest(
        `http://localhost/api/admin/review-reports/${REPORT_ID}/${name}`,
        "POST",
        body,
        REQUEST_HEADERS,
    );
}

describe.each(ROUTES)(
    "POST /api/admin/review-reports/:id/$name",
    ({ name, handler, service }) => {
        beforeEach(() => {
            vi.clearAllMocks();
            requireRole.mockResolvedValue(ADMIN);
            service.mockResolvedValue({
                report: { id: REPORT_ID, status: "ACCEPTED" },
            });
        });

        it("resolves the report as the administrator", async () => {
            const response = await handler(
                createActionRequest(name, { reason: "  Motivo.  " }),
                createRouteContext(REPORT_ID),
            );

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({
                success: true,
                data: { report: { id: REPORT_ID, status: "ACCEPTED" } },
            });
            expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
            expect(service).toHaveBeenCalledWith(
                ADMIN,
                REPORT_ID,
                { reason: "Motivo." },
                EXPECTED_CONTEXT,
            );
        });

        it.each([undefined, "", "   "])(
            "returns 400 when the reason is %j (RN108)",
            async (reason) => {
                const response = await handler(
                    createActionRequest(name, { reason }),
                    createRouteContext(REPORT_ID),
                );

                expect(response.status).toBe(400);
                expect((await response.json()).error.message).toBe(
                    "Informe o motivo da ação.",
                );
                expect(service).not.toHaveBeenCalled();
            },
        );

        it("returns 400 for an id that is not a UUID", async () => {
            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext("report-1"),
            );

            expect(response.status).toBe(400);
            expect(service).not.toHaveBeenCalled();
        });

        it("returns 403 for a user that is not an administrator", async () => {
            requireRole.mockRejectedValueOnce(
                new ForbiddenError("Sem acesso."),
            );

            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext(REPORT_ID),
            );

            expect(response.status).toBe(403);
            expect(service).not.toHaveBeenCalled();
        });

        it("returns 404 REVIEW_REPORT_NOT_FOUND for an unknown report", async () => {
            service.mockRejectedValueOnce(
                new NotFoundError(
                    "REVIEW_REPORT_NOT_FOUND",
                    "Denúncia não encontrada.",
                ),
            );

            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext(REPORT_ID),
            );

            expect(response.status).toBe(404);
            expect((await response.json()).error.code).toBe(
                "REVIEW_REPORT_NOT_FOUND",
            );
        });

        it("returns 409 REVIEW_REPORT_ALREADY_RESOLVED", async () => {
            service.mockRejectedValueOnce(
                new ConflictError(
                    "REVIEW_REPORT_ALREADY_RESOLVED",
                    "Esta denúncia já foi resolvida.",
                ),
            );

            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext(REPORT_ID),
            );

            expect(response.status).toBe(409);
            expect((await response.json()).error.code).toBe(
                "REVIEW_REPORT_ALREADY_RESOLVED",
            );
        });
    },
);
