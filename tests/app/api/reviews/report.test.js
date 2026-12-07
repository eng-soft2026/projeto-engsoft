import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/reviews/[id]/report/route.js";
import { ConflictError, NotFoundError } from "../../../../src/lib/errors.js";
import {
    HOTEL_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, reportReview } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    reportReview: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/review-report-service.js", () => ({
    reviewReportService: { reportReview },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const URL = `http://localhost/api/reviews/${HOTEL_ID}/report`;

describe("POST /api/reviews/:id/report", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(MANAGER);
        reportReview.mockResolvedValue({ report: { id: "report-1" } });
    });

    it("records the manager report", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { reason: " Conteúdo ofensivo. " }),
            createRouteContext(),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            report: { id: "report-1" },
        });
        expect(requireRole).toHaveBeenCalledWith(["MANAGER"]);
        expect(reportReview).toHaveBeenCalledWith(MANAGER, HOTEL_ID, {
            reason: "Conteúdo ofensivo.",
        });
    });

    it.each([
        ["no reason", {}],
        ["an empty reason", { reason: "  " }],
        ["a reason over 1000 characters", { reason: "a".repeat(1001) }],
        ["another key", { reason: "Ofensiva.", status: "ACCEPTED" }],
    ])("answers 400 for %s", async (_, body) => {
        const response = await POST(
            createJsonRequest(URL, "POST", body),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
        expect(reportReview).not.toHaveBeenCalled();
    });

    it("answers 400 for a review id that is not a UUID", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { reason: "Ofensiva." }),
            createRouteContext("review-1"),
        );

        expect(response.status).toBe(400);
        expect(reportReview).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND for a review of another hotel", async () => {
        reportReview.mockRejectedValue(
            new NotFoundError("REVIEW_NOT_FOUND", "Avaliação não encontrada."),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { reason: "Ofensiva." }),
            createRouteContext(),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("REVIEW_NOT_FOUND");
    });

    it("answers 409 REVIEW_REPORT_ALREADY_EXISTS for a duplicate report", async () => {
        reportReview.mockRejectedValue(
            new ConflictError(
                "REVIEW_REPORT_ALREADY_EXISTS",
                "Você já denunciou esta avaliação.",
            ),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { reason: "Ofensiva." }),
            createRouteContext(),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "REVIEW_REPORT_ALREADY_EXISTS",
        );
    });
});
