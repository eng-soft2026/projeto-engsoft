import { MAX_PAGE_SIZE } from "./pagination.js";

export const MAX_IMPRESSION_BATCH_SIZE = MAX_PAGE_SIZE;

export const SEARCH_IMPRESSION_RATE_LIMIT = Object.freeze({
    keyPrefix: "search-impression-requests",
    maxAttempts: 60,
    windowSeconds: 60,
});

export const SEARCH_CLICK_RATE_LIMIT = Object.freeze({
    keyPrefix: "search-click-requests",
    maxAttempts: 60,
    windowSeconds: 60,
});
