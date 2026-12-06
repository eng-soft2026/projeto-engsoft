import { DEFAULT_SEARCH_SORT, SEARCH_SORTS } from "../../constants/search.js";
import { buildSearchPageHref } from "./search-href.js";

const SORT_LABELS = Object.freeze({
    [SEARCH_SORTS.RELEVANCE]: "Relevância",
    [SEARCH_SORTS.PRICE_ASC]: "Menor preço",
    [SEARCH_SORTS.PRICE_DESC]: "Maior preço",
    [SEARCH_SORTS.RATING]: "Melhor avaliação",
    [SEARCH_SORTS.DISTANCE]: "Distância",
});

const PRICE_SORTS = new Set([SEARCH_SORTS.PRICE_ASC, SEARCH_SORTS.PRICE_DESC]);

export function isPriceSort(sort) {
    return PRICE_SORTS.has(sort);
}

export function hasSearchOrigin(query) {
    return query?.lat !== undefined && query?.lng !== undefined;
}

export function readSearchSort(query) {
    return query?.sort ?? DEFAULT_SEARCH_SORT;
}

export function buildSortOptions(query) {
    const hasDates = Boolean(query?.checkIn);
    return Object.values(SEARCH_SORTS).map((sort) => ({
        value: sort,
        label: SORT_LABELS[sort],
        isDisabled: isPriceSort(sort) && !hasDates,
    }));
}

function resolveLocation(query, sort, origin) {
    if (sort === SEARCH_SORTS.DISTANCE) {
        return origin ?? { lat: query.lat, lng: query.lng };
    }
    if (query.radiusKm === undefined) {
        return { lat: undefined, lng: undefined };
    }
    return {};
}

export function buildSortedSearchHref(query, sort, origin) {
    return buildSearchPageHref({
        ...query,
        ...resolveLocation(query, sort, origin),
        sort,
    });
}
