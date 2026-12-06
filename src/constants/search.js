export const SEARCH_CACHE_KEY_PREFIX = "search";
export const SEARCH_CACHE_TTL_SECONDS = 300;

export const MAX_RECENT_SEARCHES = 10;
export const MAX_SEARCH_DESTINATION_LENGTH = 200;
export const MAX_SEARCH_TEXT_LENGTH = 150;
export const MAX_SEARCH_ROOMS = 20;

export const SEARCH_FILTER_KEYS = Object.freeze([
    "q",
    "city",
    "state",
    "neighborhood",
    "adults",
    "children",
    "rooms",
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

export const MIN_SEARCH_RADIUS_KM = 1;
export const MAX_SEARCH_RADIUS_KM = 200;
export const MAX_SEARCH_AMENITIES = 20;
export const MIN_SEARCH_RATING = 1;
export const MAX_SEARCH_RATING = 5;

export const SEARCH_SORTS = Object.freeze({
    RELEVANCE: "relevance",
    PRICE_ASC: "price_asc",
    PRICE_DESC: "price_desc",
    RATING: "rating",
    DISTANCE: "distance",
});
export const DEFAULT_SEARCH_SORT = SEARCH_SORTS.RELEVANCE;
