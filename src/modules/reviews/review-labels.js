import { RESERVATION_ROOM_STATUSES } from "../../constants/reservation-statuses.js";

export const HOTEL_REVIEWS_SECTION_ID = "avaliacoes";

export const HOTEL_REVIEWS_PAGE_SIZE = 5;

export const REVIEW_SCORE_SCALE = 5;

export const REVIEW_CRITERION_LABELS = Object.freeze({
    cleanliness: "Limpeza",
    location: "Localização",
    service: "Atendimento",
    comfort: "Conforto",
    valueForMoney: "Custo-benefício",
});

export const REVIEW_CRITERION_KEYS = Object.freeze(
    Object.keys(REVIEW_CRITERION_LABELS),
);

const REVIEW_DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
});

const STAY_MONTH_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});

const RATING_FORMAT = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
});

export function formatReviewDate(isoDate) {
    return REVIEW_DATE_FORMAT.format(new Date(isoDate));
}

export function formatStayMonth(calendarDate) {
    const parts = STAY_MONTH_FORMAT.formatToParts(
        new Date(`${calendarDate}T00:00:00.000Z`),
    );
    const month = parts.find(({ type }) => type === "month")?.value ?? "";
    const year = parts.find(({ type }) => type === "year")?.value ?? "";
    return `Hospedou-se em ${month} ${year}`;
}

export function formatRatingValue(value) {
    return RATING_FORMAT.format(value);
}

export function formatReviewCount(total) {
    return total === 1 ? "1 avaliação" : `${total} avaliações`;
}

export function formatShowAllReviewsLabel(total) {
    return `Ver todas as ${formatReviewCount(total)}`;
}

export function readAuthorInitial(authorName) {
    return authorName.trim().charAt(0).toUpperCase();
}

export function buildHotelReviewsHref(hotelId) {
    return `/hotels/${hotelId}#${HOTEL_REVIEWS_SECTION_ID}`;
}

export function buildHotelReviewsApiPath(hotelId, page) {
    const query = new URLSearchParams({
        page: String(page),
        pageSize: String(HOTEL_REVIEWS_PAGE_SIZE),
    });
    return `/api/public/hotels/${hotelId}/reviews?${query}`;
}

export function canReviewRoom(room) {
    return room.status === RESERVATION_ROOM_STATUSES.COMPLETED && !room.review;
}
