import {
    DISCOUNT_TYPES,
    PROMOTION_STATUSES,
    PROMOTION_TARGET_TYPES,
} from "../../constants/promotion.js";
import { hotelParamsSchema } from "../../schemas/hotel-schemas.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";
import { formatCalendarDate } from "../../utils/calendar-date.js";
import {
    formatDecimalForDisplay,
    formatPrice,
} from "../room-types/room-type-labels.js";

export const MANAGER_PROMOTIONS_PATH = "/manager/promotions";

export const MANAGER_PROMOTIONS_PAGE_SIZE = 10;

const WHOLE_FRACTION_SUFFIX = ".00";

export const DISCOUNT_TYPE_OPTIONS = Object.freeze([
    Object.freeze({
        value: DISCOUNT_TYPES.PERCENTAGE,
        label: "Percentual (%)",
    }),
    Object.freeze({
        value: DISCOUNT_TYPES.FIXED_AMOUNT,
        label: "Valor fixo por diária (R$)",
    }),
]);

export const PROMOTION_STATUS_BADGES = Object.freeze({
    [PROMOTION_STATUSES.ACTIVE]: Object.freeze({
        label: "Ativa",
        tone: "success",
    }),
    [PROMOTION_STATUSES.SCHEDULED]: Object.freeze({
        label: "Agendada",
        tone: "info",
    }),
    [PROMOTION_STATUSES.INACTIVE]: Object.freeze({
        label: "Inativa",
        tone: "neutral",
    }),
    [PROMOTION_STATUSES.EXPIRED]: Object.freeze({
        label: "Expirada",
        tone: "warning",
    }),
});

export const PROMOTION_TARGET_TYPE_LABELS = Object.freeze({
    [PROMOTION_TARGET_TYPES.HOTEL]: "Hotel",
    [PROMOTION_TARGET_TYPES.UNIT]: "Unidades",
    [PROMOTION_TARGET_TYPES.ROOM_TYPE]: "Tipos de acomodação",
    [PROMOTION_TARGET_TYPES.ROOM]: "Quartos",
});

export function getPromotionStatusBadge(status) {
    return (
        PROMOTION_STATUS_BADGES[status] ??
        PROMOTION_STATUS_BADGES[PROMOTION_STATUSES.INACTIVE]
    );
}

function formatPercentage(value) {
    const text = String(value);
    const trimmed = text.endsWith(WHOLE_FRACTION_SUFFIX)
        ? text.slice(0, -WHOLE_FRACTION_SUFFIX.length)
        : text;
    return `${formatDecimalForDisplay(trimmed)}%`;
}

export function formatPromotionDiscount({ discountType, discountValue }) {
    if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
        return `${formatPercentage(discountValue)} por diária`;
    }
    return `${formatPrice(discountValue)} por diária`;
}

export function formatDateRange(from, until) {
    return `${formatCalendarDate(from)} a ${formatCalendarDate(until)}`;
}

export function describePromotionTarget({ type, name }) {
    if (type === PROMOTION_TARGET_TYPES.ROOM) {
        return `Quarto ${name}`;
    }
    return name;
}

export function formatPromotionUsage({ usageCount, usageLimit }) {
    if (usageLimit === null) {
        return `${usageCount} usos, sem limite`;
    }
    return `${usageCount} de ${usageLimit} usos`;
}

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

export function readManagerPromotionQuery(searchParams = {}) {
    const hotelId = readText(searchParams.hotelId);
    const isValidHotelId =
        hotelId && hotelParamsSchema.safeParse({ id: hotelId }).success;
    const pagination = paginationQuerySchema.safeParse({
        page: readText(searchParams.page),
    });
    return {
        hotelId: isValidHotelId ? hotelId : undefined,
        page: pagination.success ? pagination.data.page : 1,
        pageSize: MANAGER_PROMOTIONS_PAGE_SIZE,
    };
}

export function buildManagerPromotionsHref({ hotelId } = {}, page = 1) {
    const params = new URLSearchParams();
    if (hotelId) {
        params.set("hotelId", hotelId);
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query
        ? `${MANAGER_PROMOTIONS_PATH}?${query}`
        : MANAGER_PROMOTIONS_PATH;
}
