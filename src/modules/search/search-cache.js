import { createHash } from "node:crypto";
import {
    SEARCH_CACHE_KEY_PREFIX,
    SEARCH_CACHE_TTL_SECONDS,
} from "../../constants/search.js";
import { logger as defaultLogger, serializeError } from "../../lib/logger.js";
import { getRedis as defaultGetRedis } from "../../lib/redis.js";

const SEARCH_CACHE_KEY_FIELDS = Object.freeze([
    "q",
    "city",
    "state",
    "neighborhood",
    "checkIn",
    "checkOut",
    "adults",
    "children",
    "rooms",
]);

function normalizeKeyValue(value) {
    if (value === undefined || value === null) {
        return null;
    }
    return typeof value === "string" ? value.trim().toLowerCase() : value;
}

export function buildSearchCacheKey(query) {
    const fingerprint = SEARCH_CACHE_KEY_FIELDS.map((field) =>
        normalizeKeyValue(query[field]),
    );
    const hash = createHash("sha256")
        .update(JSON.stringify(fingerprint))
        .digest("hex");
    return `${SEARCH_CACHE_KEY_PREFIX}:${hash}`;
}

export function createSearchCache({
    getRedis = defaultGetRedis,
    logger = defaultLogger,
    ttlSeconds = SEARCH_CACHE_TTL_SECONDS,
} = {}) {
    async function read(query) {
        try {
            const redis = await getRedis();
            const value = await redis.get(buildSearchCacheKey(query));
            if (value === null) {
                return { isHit: false };
            }
            return { isHit: true, cards: JSON.parse(value) };
        } catch (error) {
            logger.warn("Search cache read failed", {
                error: serializeError(error),
            });
            return { isHit: false };
        }
    }

    async function write(query, cards) {
        try {
            const redis = await getRedis();
            await redis.set(buildSearchCacheKey(query), JSON.stringify(cards), {
                expiration: { type: "EX", value: ttlSeconds },
            });
        } catch (error) {
            logger.warn("Search cache write failed", {
                error: serializeError(error),
            });
        }
    }

    return Object.freeze({ read, write });
}

export const searchCache = createSearchCache();
