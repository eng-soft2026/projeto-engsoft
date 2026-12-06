import { DEFAULT_PAGE_SIZE } from "../../constants/pagination.js";
import {
    DEFAULT_SEARCH_SORT,
    SEARCH_FILTER_KEYS,
} from "../../constants/search.js";

export const SEARCH_PATH = "/search";

const FIRST_PAGE = 1;
const DATED_FILTER_KEYS = new Set(["minPrice", "maxPrice"]);

function hasValue(value) {
    if (Array.isArray(value)) {
        return value.length > 0;
    }
    return value !== undefined && value !== null && value !== "";
}

function serializeValue(value) {
    return Array.isArray(value) ? value.join(",") : String(value);
}

export function buildSearchHref(query) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
        if (hasValue(value)) {
            params.set(name, serializeValue(value));
        }
    }
    const queryString = params.toString();
    return queryString ? `${SEARCH_PATH}?${queryString}` : SEARCH_PATH;
}

export function buildSearchPageHref(
    query,
    { page = FIRST_PAGE, pageSize = DEFAULT_PAGE_SIZE } = {},
) {
    return buildSearchHref({
        ...query,
        sort: query.sort === DEFAULT_SEARCH_SORT ? undefined : query.sort,
        page: page === FIRST_PAGE ? undefined : page,
        pageSize: pageSize === DEFAULT_PAGE_SIZE ? undefined : pageSize,
    });
}

function keepDatedFilters(filters, checkIn) {
    if (checkIn) {
        return filters;
    }
    return Object.fromEntries(
        Object.entries(filters).filter(([key]) => !DATED_FILTER_KEYS.has(key)),
    );
}

export function buildSearchFormHref(
    { destination, checkIn, checkOut, adults, children, rooms },
    filters = {},
) {
    return buildSearchHref({
        q: destination,
        checkIn,
        checkOut,
        adults,
        children,
        rooms,
        ...keepDatedFilters(filters, checkIn),
    });
}

export function buildDestinationHref({ city, state }) {
    return buildSearchHref({ city, state });
}

export function buildRecentSearchHref({ checkIn, checkOut, filters }) {
    const filterEntries = SEARCH_FILTER_KEYS.map((key) => [
        key,
        filters?.[key],
    ]);
    return buildSearchHref({
        ...Object.fromEntries(filterEntries),
        checkIn,
        checkOut,
    });
}
