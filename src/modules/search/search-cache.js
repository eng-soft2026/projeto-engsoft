import { createHash } from "node:crypto";
import {
    SEARCH_CACHE_KEY_PREFIX,
    SEARCH_CACHE_TTL_SECONDS,
    SEARCH_FILTER_KEYS,
} from "../../constants/search.js";
import { logger as defaultLogger, serializeError } from "../../lib/logger.js";
import { getRedis as defaultGetRedis } from "../../lib/redis.js";

const SEARCH_CACHE_KEY_FIELDS = Object.freeze([
    ...SEARCH_FILTER_KEYS,
    "checkIn",
    "checkOut",
    "sort",
]);

function normalizeKeyValue(value) {
    if (value === undefined || value === null) {
        return null;
    }
    return typeof value === "string" ? value.trim().toLowerCase() : value;
}

const SEARCH_CACHE_VERSION_KEY = `${SEARCH_CACHE_KEY_PREFIX}:version`;

export function buildSearchCacheKey(query, version = 0) {
    const fingerprint = [
        version,
        ...SEARCH_CACHE_KEY_FIELDS.map((field) =>
            normalizeKeyValue(query[field]),
        ),
    ];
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
    async function buildVersionedKey(redis, query) {
        const version = await redis.get(SEARCH_CACHE_VERSION_KEY);
        return buildSearchCacheKey(query, Number(version ?? 0));
    }

    async function read(query) {
        try {
            const redis = await getRedis();
            const value = await redis.get(
                await buildVersionedKey(redis, query),
            );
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
            const key = await buildVersionedKey(redis, query);
            await redis.set(key, JSON.stringify(cards), {
                expiration: { type: "EX", value: ttlSeconds },
            });
        } catch (error) {
            logger.warn("Search cache write failed", {
                error: serializeError(error),
            });
        }
    }

    async function invalidate() {
        try {
            const redis = await getRedis();
            await redis.incr(SEARCH_CACHE_VERSION_KEY);
        } catch (error) {
            logger.warn("Search cache invalidation failed", {
                error: serializeError(error),
            });
        }
    }

    return Object.freeze({ read, write, invalidate });
}

export const searchCache = createSearchCache();
