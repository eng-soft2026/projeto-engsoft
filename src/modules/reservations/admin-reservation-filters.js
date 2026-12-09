import { RESERVATION } from "../../constants/reservation.js";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const ADMIN_RESERVATIONS_PATH = "/admin/reservations";

const RESERVATION_STATUS_VALUES = Object.freeze(
    Object.values(RESERVATION_STATUSES),
);

const CODE_PATTERN = new RegExp(
    `^[${RESERVATION.codeAlphabet}]{1,${RESERVATION.codeLength}}$`,
);

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

function readStatus(value) {
    const status = readText(value);
    return RESERVATION_STATUS_VALUES.includes(status) ? status : undefined;
}

function readCode(value) {
    const code = readText(value)?.toUpperCase();
    return code && CODE_PATTERN.test(code) ? code : undefined;
}

function readPage(page) {
    const result = paginationQuerySchema.safeParse({ page: readText(page) });
    return result.success ? result.data : paginationQuerySchema.parse({});
}

export function readAdminReservationQuery(searchParams = {}) {
    return {
        status: readStatus(searchParams.status),
        code: readCode(searchParams.code),
        ...readPage(searchParams.page),
    };
}

export function buildAdminReservationsHref({ status, code } = {}, page = 1) {
    const params = new URLSearchParams();
    if (status) {
        params.set("status", status);
    }
    if (code) {
        params.set("code", code);
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query
        ? `${ADMIN_RESERVATIONS_PATH}?${query}`
        : ADMIN_RESERVATIONS_PATH;
}

export function buildAdminReservationHref(reservationId) {
    return `${ADMIN_RESERVATIONS_PATH}/${reservationId}`;
}
