import {
    AVAILABILITY_CACHE_KEY_PREFIX,
    AVAILABILITY_CACHE_TTL_SECONDS,
} from "../../constants/availability.js";
import { logger as defaultLogger, serializeError } from "../../lib/logger.js";
import { getRedis as defaultGetRedis } from "../../lib/redis.js";
import { unitRepository as defaultUnitRepository } from "../../repositories/unit-repository.js";
import { searchCache as defaultSearchCache } from "../search/search-cache.js";

export function buildAvailabilityVersionKey(unitId) {
    return `${AVAILABILITY_CACHE_KEY_PREFIX}:${unitId}:version`;
}

export function buildAvailabilityCacheKey(
    { unitId, checkIn, checkOut, guests },
    version = 0,
) {
    return [
        AVAILABILITY_CACHE_KEY_PREFIX,
        unitId,
        `v${version}`,
        checkIn,
        checkOut,
        guests,
    ].join(":");
}

export function createAvailabilityCache({
    getRedis = defaultGetRedis,
    logger = defaultLogger,
    ttlSeconds = AVAILABILITY_CACHE_TTL_SECONDS,
    searchCache = defaultSearchCache,
    unitRepository = defaultUnitRepository,
} = {}) {
    async function buildVersionedKey(redis, params) {
        const version = await redis.get(
            buildAvailabilityVersionKey(params.unitId),
        );
        return buildAvailabilityCacheKey(params, Number(version ?? 0));
    }

    async function read(params) {
        try {
            const redis = await getRedis();
            const value = await redis.get(
                await buildVersionedKey(redis, params),
            );
            if (value === null) {
                return { isHit: false };
            }
            return { isHit: true, rooms: JSON.parse(value) };
        } catch (error) {
            logger.warn("Availability cache read failed", {
                error: serializeError(error),
            });
            return { isHit: false };
        }
    }

    async function write(params, rooms) {
        try {
            const redis = await getRedis();
            const key = await buildVersionedKey(redis, params);
            await redis.set(key, JSON.stringify(rooms), {
                expiration: { type: "EX", value: ttlSeconds },
            });
        } catch (error) {
            logger.warn("Availability cache write failed", {
                error: serializeError(error),
            });
        }
    }

    async function invalidateUnits(unitIds) {
        const uniqueIds = [...new Set(unitIds.filter(Boolean))];
        try {
            const redis = await getRedis();
            for (const unitId of uniqueIds) {
                await redis.incr(buildAvailabilityVersionKey(unitId));
            }
        } catch (error) {
            logger.warn("Availability cache invalidation failed", {
                error: serializeError(error),
            });
        }
        await searchCache.invalidate();
    }

    async function invalidateHotel(hotelId) {
        try {
            const units = await unitRepository.listIdsByHotel(hotelId);
            await invalidateUnits(units.map((unit) => unit.id));
        } catch (error) {
            logger.warn("Availability cache invalidation failed", {
                error: serializeError(error),
            });
            await searchCache.invalidate();
        }
    }

    return Object.freeze({ read, write, invalidateUnits, invalidateHotel });
}

export const availabilityCache = createAvailabilityCache();
