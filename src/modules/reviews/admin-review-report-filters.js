import { REVIEW_REPORT_STATUSES } from "../../constants/review.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const ADMIN_REVIEW_REPORTS_PATH = "/admin/reports";

export const REVIEW_REPORT_STATUS_LABELS = Object.freeze({
    [REVIEW_REPORT_STATUSES.PENDING]: "Pendente",
    [REVIEW_REPORT_STATUSES.ACCEPTED]: "Aceita (avaliação oculta)",
    [REVIEW_REPORT_STATUSES.REJECTED]: "Rejeitada (avaliação mantida)",
});

export const REVIEW_REPORT_STATUS_TONES = Object.freeze({
    [REVIEW_REPORT_STATUSES.PENDING]: "warning",
    [REVIEW_REPORT_STATUSES.ACCEPTED]: "danger",
    [REVIEW_REPORT_STATUSES.REJECTED]: "success",
});

export const REVIEW_REPORT_STATUS_OPTIONS = Object.freeze(
    Object.entries(REVIEW_REPORT_STATUS_LABELS).map(([value, label]) =>
        Object.freeze({ value, label }),
    ),
);

export function getReviewReportStatusLabel(status) {
    return REVIEW_REPORT_STATUS_LABELS[status] ?? status;
}

export function getReviewReportStatusTone(status) {
    return REVIEW_REPORT_STATUS_TONES[status] ?? "neutral";
}

function readStatus(status) {
    if (typeof status !== "string") {
        return REVIEW_REPORT_STATUSES.PENDING;
    }
    const value = status.trim();
    return REVIEW_REPORT_STATUS_LABELS[value]
        ? value
        : REVIEW_REPORT_STATUSES.PENDING;
}

function readPage(page) {
    const result = paginationQuerySchema.safeParse({ page });
    if (!result.success) {
        return paginationQuerySchema.parse({});
    }
    return result.data;
}

export function readAdminReviewReportsQuery(searchParams = {}) {
    return {
        status: readStatus(searchParams.status),
        ...readPage(searchParams.page),
    };
}

export function buildAdminReviewReportsHref(
    status = REVIEW_REPORT_STATUSES.PENDING,
    page = 1,
) {
    const params = new URLSearchParams();
    if (status !== REVIEW_REPORT_STATUSES.PENDING) {
        params.set("status", status);
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query
        ? `${ADMIN_REVIEW_REPORTS_PATH}?${query}`
        : ADMIN_REVIEW_REPORTS_PATH;
}
