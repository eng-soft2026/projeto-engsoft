import { calendarDateToDate } from "../../utils/calendar-date.js";
import { floorToCents, toDecimalString } from "../../utils/money.js";

export const UNIT_PATH_PREFIX = "/units";

const STAY_PARAM_KEYS = Object.freeze([
    "checkIn",
    "checkOut",
    "adults",
    "children",
    "rooms",
]);

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export function countNights({ checkIn, checkOut }) {
    if (!checkIn || !checkOut) {
        return null;
    }
    const elapsed =
        calendarDateToDate(checkOut).getTime() -
        calendarDateToDate(checkIn).getTime();
    return Math.round(elapsed / MILLISECONDS_PER_DAY);
}

function calculatePerNight(totalPrice, nights) {
    return toDecimalString(floorToCents(floorToCents(totalPrice).div(nights)));
}

function presentOriginalPrice(originalPrice, nights) {
    if (!originalPrice) {
        return { originalTotal: null, originalPerNight: null };
    }
    return {
        originalTotal: toDecimalString(originalPrice),
        originalPerNight: calculatePerNight(originalPrice, nights),
    };
}

function presentPrice({ price: totalPrice, originalPrice }, nights) {
    if (totalPrice === null || !nights) {
        return null;
    }
    return {
        total: toDecimalString(totalPrice),
        perNight: calculatePerNight(totalPrice, nights),
        ...presentOriginalPrice(originalPrice, nights),
        nights,
    };
}

export function pickStayParams(query) {
    const entries = STAY_PARAM_KEYS.map((key) => [key, query?.[key]]).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
    );
    return Object.fromEntries(entries);
}

export function buildStayHref(path, query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(pickStayParams(query))) {
        params.set(key, String(value));
    }
    const queryString = params.toString();
    return queryString ? `${path}?${queryString}` : path;
}

export function buildUnitResultHref(unitId, query) {
    return buildStayHref(
        `${UNIT_PATH_PREFIX}/${encodeURIComponent(unitId)}`,
        query,
    );
}

export function presentSearchResult(card, query) {
    return {
        ...card,
        href: buildUnitResultHref(card.unitId, query),
        price: presentPrice(card, countNights(query)),
    };
}
