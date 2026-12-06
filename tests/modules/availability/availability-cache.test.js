import { describe, expect, it, vi } from "vitest";
import { AVAILABILITY_CACHE_TTL_SECONDS } from "../../../src/constants/availability.js";
import {
    buildAvailabilityCacheKey,
    createAvailabilityCache,
} from "../../../src/modules/availability/availability-cache.js";
import { createFakeClock } from "../../helpers/factories/index.js";
import { createFakeRedis } from "../../helpers/fake-redis.js";

const HOTEL_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const UNIT_ID = "b1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0001";
const OTHER_UNIT_ID = "b1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0002";

const PARAMS = Object.freeze({
    unitId: UNIT_ID,
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    guests: 2,
});

const ROOMS = [{ id: "room-1", number: "101" }];

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function buildCache({ unitIds = [UNIT_ID, OTHER_UNIT_ID] } = {}) {
    const clock = createFakeClock("2026-12-06T12:00:00.000Z");
    const redis = createFakeRedis({ now: clock.now });
    const logger = createFakeLogger();
    const searchCache = { invalidate: vi.fn(async () => {}) };
    const unitRepository = {
        listIdsByHotel: vi.fn(async () => unitIds.map((id) => ({ id }))),
    };
    const cache = createAvailabilityCache({
        getRedis: async () => redis,
        logger,
        searchCache,
        unitRepository,
    });
    return { cache, redis, clock, logger, searchCache, unitRepository };
}

describe("buildAvailabilityCacheKey", () => {
    it("keys by unit, version, period and guests", () => {
        expect(buildAvailabilityCacheKey(PARAMS, 3)).toBe(
            `availability:${UNIT_ID}:v3:2027-03-10:2027-03-12:2`,
        );
        expect(buildAvailabilityCacheKey({ ...PARAMS, guests: 3 })).not.toBe(
            buildAvailabilityCacheKey(PARAMS),
        );
    });
});

describe("createAvailabilityCache", () => {
    it("misses, then hits after a write", async () => {
        const { cache } = buildCache();

        expect(await cache.read(PARAMS)).toEqual({ isHit: false });
        await cache.write(PARAMS, ROOMS);

        expect(await cache.read(PARAMS)).toEqual({ isHit: true, rooms: ROOMS });
    });

    it("expires after the short TTL", async () => {
        const { cache, clock } = buildCache();
        await cache.write(PARAMS, ROOMS);

        clock.advance({ seconds: AVAILABILITY_CACHE_TTL_SECONDS });

        expect(await cache.read(PARAMS)).toEqual({ isHit: false });
    });

    it("misses after the unit is invalidated and also invalidates the search cache", async () => {
        const { cache, searchCache } = buildCache();
        const otherParams = { ...PARAMS, unitId: OTHER_UNIT_ID };
        await cache.write(PARAMS, ROOMS);
        await cache.write(otherParams, ROOMS);

        await cache.invalidateUnits([UNIT_ID, UNIT_ID]);

        expect(await cache.read(PARAMS)).toEqual({ isHit: false });
        expect(await cache.read(otherParams)).toEqual({
            isHit: true,
            rooms: ROOMS,
        });
        expect(searchCache.invalidate).toHaveBeenCalledOnce();
    });

    it("ignores a write computed before the invalidation", async () => {
        const { cache, redis } = buildCache();
        const staleKey = buildAvailabilityCacheKey(PARAMS, 0);

        await cache.invalidateUnits([UNIT_ID]);
        await redis.set(staleKey, JSON.stringify(ROOMS));

        expect(await cache.read(PARAMS)).toEqual({ isHit: false });
    });

    it("invalidates every unit of a hotel", async () => {
        const { cache, unitRepository } = buildCache();
        const otherParams = { ...PARAMS, unitId: OTHER_UNIT_ID };
        await cache.write(PARAMS, ROOMS);
        await cache.write(otherParams, ROOMS);

        await cache.invalidateHotel(HOTEL_ID);

        expect(unitRepository.listIdsByHotel).toHaveBeenCalledWith(HOTEL_ID);
        expect(await cache.read(PARAMS)).toEqual({ isHit: false });
        expect(await cache.read(otherParams)).toEqual({ isHit: false });
    });

    it("fails open when Redis is unavailable", async () => {
        const logger = createFakeLogger();
        const searchCache = { invalidate: vi.fn(async () => {}) };
        const cache = createAvailabilityCache({
            getRedis: async () => {
                throw new Error("connection refused");
            },
            logger,
            searchCache,
        });

        await expect(cache.write(PARAMS, ROOMS)).resolves.toBeUndefined();
        await expect(cache.read(PARAMS)).resolves.toEqual({ isHit: false });
        await expect(cache.invalidateUnits([UNIT_ID])).resolves.toBeUndefined();
        expect(logger.warn).toHaveBeenCalledTimes(3);
        expect(searchCache.invalidate).toHaveBeenCalledOnce();
    });

    it("still invalidates the search cache when the hotel units cannot be read", async () => {
        const { cache, logger, searchCache, unitRepository } = buildCache();
        unitRepository.listIdsByHotel.mockRejectedValueOnce(
            new Error("database down"),
        );

        await expect(cache.invalidateHotel(HOTEL_ID)).resolves.toBeUndefined();

        expect(logger.warn).toHaveBeenCalledOnce();
        expect(searchCache.invalidate).toHaveBeenCalledOnce();
    });
});
