import { describe, expect, it } from "vitest";
import {
    ADMIN_REVIEW_REPORT_ACTIONS,
    ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH,
    buildAdminReviewReportActionRequest,
    validateAdminReviewReportReason,
} from "../../../src/modules/reviews/admin-review-report-actions.js";

describe("validateAdminReviewReportReason", () => {
    it("requires a reason", () => {
        expect(validateAdminReviewReportReason()).toBe(
            "Informe o motivo da decisão.",
        );
        expect(validateAdminReviewReportReason("   ")).toBe(
            "Informe o motivo da decisão.",
        );
    });

    it("limits the trimmed reason length", () => {
        expect(
            validateAdminReviewReportReason(
                "x".repeat(ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH + 1),
            ),
        ).toBe("O motivo deve ter no máximo 1000 caracteres.");
        expect(
            validateAdminReviewReportReason(
                ` ${"x".repeat(ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH)} `,
            ),
        ).toBeNull();
    });
});

describe("buildAdminReviewReportActionRequest", () => {
    it("posts the trimmed reason to accept when hiding the review", () => {
        expect(
            buildAdminReviewReportActionRequest(
                "report-1",
                ADMIN_REVIEW_REPORT_ACTIONS.HIDE,
                "  Ofensiva ",
            ),
        ).toEqual({
            path: "/api/admin/review-reports/report-1/accept",
            options: { method: "POST", body: { reason: "Ofensiva" } },
        });
    });

    it("posts to reject when keeping the review", () => {
        expect(
            buildAdminReviewReportActionRequest(
                "report-1",
                ADMIN_REVIEW_REPORT_ACTIONS.KEEP,
                "Dentro das regras",
            ).path,
        ).toBe("/api/admin/review-reports/report-1/reject");
    });
});
