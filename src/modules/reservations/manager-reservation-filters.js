import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { hotelParamsSchema } from "../../schemas/hotel-schemas.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";
import { hotelReservationListQuerySchema } from "../../schemas/reservation-schemas.js";

export const MANAGER_RESERVATIONS_PATH = "/manager/reservations";

const RESERVATION_STATUS_VALUES = Object.freeze(
    Object.values(RESERVATION_STATUSES),
);

const HREF_FILTER_FIELDS = Object.freeze([
    "hotelId",
    "unitId",
    "status",
    "from",
    "to",
]);

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

function readHotelId(searchParams) {
    const hotelId = readText(searchParams.hotelId);
    if (!hotelId || !hotelParamsSchema.safeParse({ id: hotelId }).success) {
        return undefined;
    }
    return hotelId;
}

function readUnitId(searchParams) {
    const unitId = readText(searchParams.unitId);
    if (
        !unitId ||
        !hotelReservationListQuerySchema.safeParse({ unitId }).success
    ) {
        return undefined;
    }
    return unitId;
}

function readStatus(searchParams) {
    const status = readText(searchParams.status);
    if (!status || !RESERVATION_STATUS_VALUES.includes(status)) {
        return undefined;
    }
    return status;
}

function readPeriod(searchParams) {
    const from = readText(searchParams.from);
    const to = readText(searchParams.to);
    if (!from && !to) {
        return { period: {} };
    }
    const result = hotelReservationListQuerySchema.safeParse({ from, to });
    if (!result.success) {
        return { period: {}, periodError: result.error.issues[0].message };
    }
    return { period: { from, to } };
}

function readPagination(searchParams) {
    const result = paginationQuerySchema.safeParse({
        page: readText(searchParams.page),
    });
    return result.success ? result.data : paginationQuerySchema.parse({});
}

function dropEmpty(values) {
    return Object.fromEntries(
        Object.entries(values).filter(([, value]) => value !== undefined),
    );
}

export function readManagerReservationQuery(searchParams = {}) {
    const { period, periodError } = readPeriod(searchParams);
    return {
        filters: dropEmpty({
            hotelId: readHotelId(searchParams),
            unitId: readUnitId(searchParams),
            status: readStatus(searchParams),
            ...period,
        }),
        ...readPagination(searchParams),
        periodError,
    };
}

function hasOption(options, id) {
    return options.some((option) => option.id === id);
}

export function resolveSelectedHotelId(hotelId, hotels = []) {
    if (hotelId && hasOption(hotels, hotelId)) {
        return hotelId;
    }
    return hotels[0]?.id;
}

export function scopeFiltersToOptions(filters, { hotels = [], units = [] }) {
    const { hotelId, unitId, ...rest } = filters;
    const selectedHotelId = resolveSelectedHotelId(hotelId, hotels);
    if (!selectedHotelId) {
        return {};
    }
    return {
        hotelId: selectedHotelId,
        ...(unitId && hasOption(units, unitId) && { unitId }),
        ...rest,
    };
}

export function buildManagerReservationsHref(filters = {}, page = 1) {
    const params = new URLSearchParams();
    for (const field of HREF_FILTER_FIELDS) {
        if (filters[field]) {
            params.set(field, filters[field]);
        }
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query
        ? `${MANAGER_RESERVATIONS_PATH}?${query}`
        : MANAGER_RESERVATIONS_PATH;
}

export function buildManagerReservationHref(reservationId) {
    return `${MANAGER_RESERVATIONS_PATH}/${reservationId}`;
}
