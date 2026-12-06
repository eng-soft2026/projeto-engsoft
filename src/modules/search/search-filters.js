import { SEARCH_SORTS } from "../../constants/search.js";
import {
    BED_TYPE_LABELS,
    formatArea,
    formatPrice,
} from "../room-types/room-type-labels.js";
import { buildSearchPageHref } from "./search-query.js";

export const SEARCH_PANEL_FILTER_KEYS = Object.freeze([
    "minPrice",
    "maxPrice",
    "minRating",
    "amenityIds",
    "accessible",
    "acceptsPets",
    "bedTypes",
    "minArea",
    "maxArea",
    "lat",
    "lng",
    "radiusKm",
]);

export const SEARCH_RADIUS_OPTIONS_KM = Object.freeze([5, 10, 25, 50, 100]);
export const SEARCH_RATING_OPTIONS = Object.freeze([1, 2, 3, 4, 5]);

const COORDINATE_DECIMALS = 3;
const PRICE_KEYS = Object.freeze(["minPrice", "maxPrice"]);
const AREA_KEYS = Object.freeze(["minArea", "maxArea"]);
const LOCATION_KEYS = Object.freeze(["lat", "lng", "radiusKm"]);
const UNKNOWN_AMENITY_LABEL = "Comodidade";

function toText(value) {
    return value === undefined || value === null ? "" : String(value);
}

function toOptionalText(value) {
    const text = toText(value).trim();
    return text === "" ? undefined : text;
}

function toOptionalList(values) {
    return Array.isArray(values) && values.length > 0
        ? [...new Set(values)].sort()
        : undefined;
}

function omitKeys(source, keys) {
    return Object.fromEntries(
        Object.entries(source).filter(([key]) => !keys.includes(key)),
    );
}

function hasOrigin({ lat, lng }) {
    return lat !== undefined && lng !== undefined;
}

function keepValidSort(query) {
    if (query.sort === SEARCH_SORTS.DISTANCE && !hasOrigin(query)) {
        return { ...query, sort: undefined };
    }
    return query;
}

function buildFirstPageHref(query) {
    return buildSearchPageHref(keepValidSort(query));
}

function readLocation(values, sort) {
    const lat = toOptionalText(values.lat);
    const lng = toOptionalText(values.lng);
    const radiusKm = toOptionalText(values.radiusKm);
    if (!lat || !lng) {
        return {};
    }
    if (radiusKm) {
        return { lat, lng, radiusKm };
    }
    return sort === SEARCH_SORTS.DISTANCE ? { lat, lng } : {};
}

function readPrice(values, checkIn) {
    if (!checkIn) {
        return {};
    }
    return {
        minPrice: toOptionalText(values.minPrice),
        maxPrice: toOptionalText(values.maxPrice),
    };
}

export function roundCoordinate(value) {
    const factor = 10 ** COORDINATE_DECIMALS;
    return Math.round(value * factor) / factor;
}

export function pickPanelFilters(query) {
    if (!query) {
        return {};
    }
    return Object.fromEntries(
        SEARCH_PANEL_FILTER_KEYS.filter((key) => query[key] !== undefined).map(
            (key) => [key, query[key]],
        ),
    );
}

export function buildFilterFormValues(query) {
    return {
        minPrice: toText(query?.minPrice),
        maxPrice: toText(query?.maxPrice),
        minRating: toText(query?.minRating),
        amenityIds: query?.amenityIds ?? [],
        accessible: query?.accessible === true,
        acceptsPets: query?.acceptsPets === true,
        bedTypes: query?.bedTypes ?? [],
        minArea: toText(query?.minArea),
        maxArea: toText(query?.maxArea),
        lat: toText(query?.lat),
        lng: toText(query?.lng),
        radiusKm: toText(query?.radiusKm),
    };
}

export function buildFilteredSearchHref(query, values) {
    const base = omitKeys(query, [...SEARCH_PANEL_FILTER_KEYS, "sort"]);
    return buildFirstPageHref({
        ...base,
        ...readPrice(values, query.checkIn),
        minRating: toOptionalText(values.minRating),
        amenityIds: toOptionalList(values.amenityIds),
        accessible: values.accessible === true || undefined,
        acceptsPets: values.acceptsPets === true || undefined,
        bedTypes: toOptionalList(values.bedTypes),
        minArea: toOptionalText(values.minArea),
        maxArea: toOptionalText(values.maxArea),
        ...readLocation(values, query.sort),
        sort: query.sort,
    });
}

export function buildClearFiltersHref(query) {
    return buildFirstPageHref(omitKeys(query, SEARCH_PANEL_FILTER_KEYS));
}

function buildRangeLabel(prefix, { min, max }, format) {
    if (min && max) {
        return `${prefix}: ${format(min)} a ${format(max)}`;
    }
    if (min) {
        return `${prefix}: a partir de ${format(min)}`;
    }
    return `${prefix}: até ${format(max)}`;
}

function removeListItem(query, key, item) {
    return {
        ...query,
        [key]: query[key].filter((value) => value !== item),
    };
}

function createChip(key, label, query) {
    return { key, label, href: buildFirstPageHref(query) };
}

function buildPriceChips(query) {
    if (!query.minPrice && !query.maxPrice) {
        return [];
    }
    const label = buildRangeLabel(
        "Preço",
        { min: query.minPrice, max: query.maxPrice },
        formatPrice,
    );
    return [createChip("price", label, omitKeys(query, PRICE_KEYS))];
}

function buildRatingChips(query) {
    if (query.minRating === undefined) {
        return [];
    }
    return [
        createChip(
            "minRating",
            `Nota a partir de ${query.minRating}`,
            omitKeys(query, ["minRating"]),
        ),
    ];
}

function buildAmenityChips(query, amenityNames) {
    return (query.amenityIds ?? []).map((amenityId) =>
        createChip(
            `amenity-${amenityId}`,
            amenityNames.get(amenityId) ?? UNKNOWN_AMENITY_LABEL,
            removeListItem(query, "amenityIds", amenityId),
        ),
    );
}

function buildFlagChips(query) {
    const flags = [
        ["accessible", "Acessível"],
        ["acceptsPets", "Aceita pets"],
    ];
    return flags
        .filter(([key]) => query[key] === true)
        .map(([key, label]) => createChip(key, label, omitKeys(query, [key])));
}

function buildBedTypeChips(query) {
    return (query.bedTypes ?? []).map((bedType) =>
        createChip(
            `bedType-${bedType}`,
            `Cama: ${BED_TYPE_LABELS[bedType] ?? bedType}`,
            removeListItem(query, "bedTypes", bedType),
        ),
    );
}

function buildAreaChips(query) {
    if (!query.minArea && !query.maxArea) {
        return [];
    }
    const label = buildRangeLabel(
        "Área",
        { min: query.minArea, max: query.maxArea },
        formatArea,
    );
    return [createChip("area", label, omitKeys(query, AREA_KEYS))];
}

function buildDistanceChips(query) {
    if (query.radiusKm === undefined) {
        return [];
    }
    return [
        createChip(
            "distance",
            `Até ${query.radiusKm} km de você`,
            omitKeys(query, LOCATION_KEYS),
        ),
    ];
}

export function buildActiveFilterChips(query, amenities = []) {
    if (!query) {
        return [];
    }
    const amenityNames = new Map(
        amenities.map((amenity) => [amenity.id, amenity.name]),
    );
    return [
        ...buildPriceChips(query),
        ...buildRatingChips(query),
        ...buildAmenityChips(query, amenityNames),
        ...buildFlagChips(query),
        ...buildBedTypeChips(query),
        ...buildAreaChips(query),
        ...buildDistanceChips(query),
    ];
}
