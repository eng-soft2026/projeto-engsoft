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

function presentPrice(totalPrice, nights) {
    if (totalPrice === null || !nights) {
        return null;
    }
    return {
        total: toDecimalString(totalPrice),
        perNight: toDecimalString(
            floorToCents(floorToCents(totalPrice).div(nights)),
        ),
        nights,
    };
}

export function buildUnitResultHref(unitId, query) {
    const params = new URLSearchParams();
    for (const key of STAY_PARAM_KEYS) {
        const value = query[key];
        if (value !== undefined && value !== null && value !== "") {
            params.set(key, String(value));
        }
    }
    const queryString = params.toString();
    const path = `${UNIT_PATH_PREFIX}/${encodeURIComponent(unitId)}`;
    return queryString ? `${path}?${queryString}` : path;
}

export function presentSearchResult(card, query) {
    return {
        ...card,
        href: buildUnitResultHref(card.unitId, query),
        price: presentPrice(card.price, countNights(query)),
    };
}
