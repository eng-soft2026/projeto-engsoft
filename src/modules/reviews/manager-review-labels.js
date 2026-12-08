import { REVIEW_REPORT_STATUSES } from "../../constants/review.js";
import { hotelParamsSchema } from "../../schemas/hotel-schemas.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const MANAGER_REVIEWS_PATH = "/manager/reviews";

export const MANAGER_REVIEWS_PAGE_SIZE = 10;

export const REPORT_STATUS_BADGES = Object.freeze({
    [REVIEW_REPORT_STATUSES.PENDING]: Object.freeze({
        label: "Denúncia em análise",
        tone: "warning",
    }),
    [REVIEW_REPORT_STATUSES.ACCEPTED]: Object.freeze({
        label: "Denúncia aceita: avaliação oculta",
        tone: "success",
    }),
    [REVIEW_REPORT_STATUSES.REJECTED]: Object.freeze({
        label: "Denúncia rejeitada: avaliação mantida",
        tone: "neutral",
    }),
});

export function getReportStatusBadge(status) {
    return REPORT_STATUS_BADGES[status] ?? REPORT_STATUS_BADGES.PENDING;
}

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

export function readManagerReviewQuery(searchParams = {}) {
    const hotelId = readText(searchParams.hotelId);
    const isValidHotelId =
        hotelId && hotelParamsSchema.safeParse({ id: hotelId }).success;
    const pagination = paginationQuerySchema.safeParse({
        page: readText(searchParams.page),
    });
    return {
        hotelId: isValidHotelId ? hotelId : undefined,
        page: pagination.success ? pagination.data.page : 1,
        pageSize: MANAGER_REVIEWS_PAGE_SIZE,
    };
}

export function buildManagerReviewsHref({ hotelId } = {}, page = 1) {
    const params = new URLSearchParams();
    if (hotelId) {
        params.set("hotelId", hotelId);
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query ? `${MANAGER_REVIEWS_PATH}?${query}` : MANAGER_REVIEWS_PATH;
}
