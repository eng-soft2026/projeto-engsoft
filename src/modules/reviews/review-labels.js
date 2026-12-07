import { RESERVATION_ROOM_STATUSES } from "../../constants/reservation-statuses.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const HOTEL_REVIEWS_SECTION_ID = "avaliacoes";

export const HOTEL_REVIEWS_PAGE_SIZE = 10;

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

export function formatReviewDate(isoDate) {
    return REVIEW_DATE_FORMAT.format(new Date(isoDate));
}

export function formatReviewCount(total) {
    return total === 1 ? "1 avaliação" : `${total} avaliações`;
}

export function buildHotelReviewsHref(hotelId) {
    return `/hotels/${hotelId}#${HOTEL_REVIEWS_SECTION_ID}`;
}

export function buildReviewsPageHref(hotelId, page) {
    const query = new URLSearchParams({ reviewsPage: String(page) });
    return `/hotels/${hotelId}?${query}#${HOTEL_REVIEWS_SECTION_ID}`;
}

export function readReviewsPage(searchParams) {
    const parsed = paginationQuerySchema.safeParse({
        page: searchParams?.reviewsPage,
    });
    return parsed.success ? parsed.data.page : 1;
}

export function canReviewRoom(room) {
    return room.status === RESERVATION_ROOM_STATUSES.COMPLETED && !room.review;
}
