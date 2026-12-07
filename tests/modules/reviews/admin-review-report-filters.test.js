import { describe, expect, it } from "vitest";
import { REVIEW_REPORT_STATUSES } from "../../../src/constants/review.js";
import {
    ADMIN_REVIEW_REPORTS_PATH,
    REVIEW_REPORT_STATUS_OPTIONS,
    buildAdminReviewReportsHref,
    getReviewReportStatusLabel,
    getReviewReportStatusTone,
    readAdminReviewReportsQuery,
} from "../../../src/modules/reviews/admin-review-report-filters.js";

const DEFAULT_PAGE_SIZE = 20;

describe("readAdminReviewReportsQuery", () => {
    it("defaults to pending reports on the first page", () => {
        expect(readAdminReviewReportsQuery()).toEqual({
            status: REVIEW_REPORT_STATUSES.PENDING,
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("keeps a trimmed valid status and page", () => {
        expect(
            readAdminReviewReportsQuery({
                status: ` ${REVIEW_REPORT_STATUSES.ACCEPTED} `,
                page: "3",
            }),
        ).toEqual({
            status: REVIEW_REPORT_STATUSES.ACCEPTED,
            page: 3,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("falls back to pending for an unknown or unused status and to page 1 for an invalid page", () => {
        for (const status of ["OPEN", REVIEW_REPORT_STATUSES.REVIEWED, 7]) {
            expect(readAdminReviewReportsQuery({ status, page: "0" })).toEqual({
                status: REVIEW_REPORT_STATUSES.PENDING,
                page: 1,
                pageSize: DEFAULT_PAGE_SIZE,
            });
        }
    });
});

describe("buildAdminReviewReportsHref", () => {
    it("omits the default status and the first page", () => {
        expect(buildAdminReviewReportsHref()).toBe(ADMIN_REVIEW_REPORTS_PATH);
        expect(
            buildAdminReviewReportsHref(REVIEW_REPORT_STATUSES.PENDING, 1),
        ).toBe(ADMIN_REVIEW_REPORTS_PATH);
    });

    it("adds a non default status and page", () => {
        expect(
            buildAdminReviewReportsHref(REVIEW_REPORT_STATUSES.REJECTED, 2),
        ).toBe("/admin/reports?status=REJECTED&page=2");
        expect(
            buildAdminReviewReportsHref(REVIEW_REPORT_STATUSES.PENDING, 4),
        ).toBe("/admin/reports?page=4");
    });
});

describe("review report status labels", () => {
    it("offers only the statuses the moderation uses", () => {
        expect(REVIEW_REPORT_STATUS_OPTIONS.map(({ value }) => value)).toEqual([
            REVIEW_REPORT_STATUSES.PENDING,
            REVIEW_REPORT_STATUSES.ACCEPTED,
            REVIEW_REPORT_STATUSES.REJECTED,
        ]);
    });

    it("labels and tones each status, falling back for an unknown one", () => {
        expect(getReviewReportStatusLabel(REVIEW_REPORT_STATUSES.PENDING)).toBe(
            "Pendente",
        );
        expect(getReviewReportStatusTone(REVIEW_REPORT_STATUSES.ACCEPTED)).toBe(
            "danger",
        );
        expect(getReviewReportStatusLabel("OTHER")).toBe("OTHER");
        expect(getReviewReportStatusTone("OTHER")).toBe("neutral");
    });
});
