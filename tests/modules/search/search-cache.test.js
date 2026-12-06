import { describe, expect, it, vi } from "vitest";
import { SEARCH_CACHE_TTL_SECONDS } from "../../../src/constants/search.js";
import {
    buildSearchCacheKey,
    createSearchCache,
} from "../../../src/modules/search/search-cache.js";
import { createFakeClock } from "../../helpers/factories/index.js";
import { createFakeRedis } from "../../helpers/fake-redis.js";

const QUERY = Object.freeze({
    city: "Santos",
    state: "SP",
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    adults: 2,
    children: 0,
    rooms: 1,
});

const CARDS = [{ unitId: "unit-1", unitName: "Gonzaga" }];

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function buildCache() {
    const clock = createFakeClock("2026-12-06T12:00:00.000Z");
    const redis = createFakeRedis({ now: clock.now });
    const logger = createFakeLogger();
    const cache = createSearchCache({ getRedis: async () => redis, logger });
    return { cache, redis, clock, logger };
}

describe("buildSearchCacheKey", () => {
    it("ignores key order, case, blanks and absent filters", () => {
        const reordered = {
            rooms: 1,
            children: 0,
            adults: 2,
            checkOut: "2027-03-12",
            checkIn: "2027-03-10",
            state: "sp",
            city: " SANTOS ",
            q: undefined,
        };

        expect(buildSearchCacheKey(reordered)).toBe(buildSearchCacheKey(QUERY));
        expect(buildSearchCacheKey(QUERY)).toMatch(/^search:[0-9a-f]{64}$/);
    });

    it("changes with any search parameter", () => {
        const key = buildSearchCacheKey(QUERY);

        expect(buildSearchCacheKey({ ...QUERY, adults: 3 })).not.toBe(key);
        expect(
            buildSearchCacheKey({ ...QUERY, checkIn: "2027-03-11" }),
        ).not.toBe(key);
        expect(buildSearchCacheKey({ ...QUERY, q: "mar" })).not.toBe(key);
        expect(buildSearchCacheKey({ ...QUERY, sort: "price_asc" })).not.toBe(
            buildSearchCacheKey({ ...QUERY, sort: "price_desc" }),
        );
        expect(buildSearchCacheKey({ ...QUERY, maxPrice: "300.00" })).not.toBe(
            key,
        );
        expect(
            buildSearchCacheKey({ ...QUERY, amenityIds: ["amenity-1"] }),
        ).not.toBe(key);
        expect(buildSearchCacheKey({ ...QUERY, accessible: true })).not.toBe(
            key,
        );
        expect(buildSearchCacheKey({ ...QUERY, radiusKm: 10 })).not.toBe(key);
    });

    it("changes with the cache version", () => {
        expect(buildSearchCacheKey(QUERY, 1)).not.toBe(
            buildSearchCacheKey(QUERY),
        );
    });

    it("does not depend on pagination", () => {
        expect(buildSearchCacheKey({ ...QUERY, page: 3, pageSize: 5 })).toBe(
            buildSearchCacheKey(QUERY),
        );
    });
});

describe("createSearchCache", () => {
    it("misses, then hits after a write", async () => {
        const { cache } = buildCache();

        expect(await cache.read(QUERY)).toEqual({ isHit: false });
        await cache.write(QUERY, CARDS);

        expect(await cache.read(QUERY)).toEqual({ isHit: true, cards: CARDS });
    });

    it("expires after the short TTL", async () => {
        const { cache, clock } = buildCache();
        await cache.write(QUERY, CARDS);

        clock.advance({ seconds: SEARCH_CACHE_TTL_SECONDS });

        expect(await cache.read(QUERY)).toEqual({ isHit: false });
    });

    it("misses every cached search after an invalidation", async () => {
        const { cache } = buildCache();
        const otherQuery = { ...QUERY, city: "Santos", adults: 3 };
        await cache.write(QUERY, CARDS);
        await cache.write(otherQuery, CARDS);

        await cache.invalidate();

        expect(await cache.read(QUERY)).toEqual({ isHit: false });
        expect(await cache.read(otherQuery)).toEqual({ isHit: false });
        await cache.write(QUERY, CARDS);
        expect(await cache.read(QUERY)).toEqual({ isHit: true, cards: CARDS });
    });

    it("fails open when Redis is unavailable", async () => {
        const logger = createFakeLogger();
        const cache = createSearchCache({
            getRedis: async () => {
                throw new Error("connection refused");
            },
            logger,
        });

        await expect(cache.write(QUERY, CARDS)).resolves.toBeUndefined();
        await expect(cache.read(QUERY)).resolves.toEqual({ isHit: false });
        await expect(cache.invalidate()).resolves.toBeUndefined();
        expect(logger.warn).toHaveBeenCalledTimes(3);
    });
});
