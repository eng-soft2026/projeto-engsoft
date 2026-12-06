import { createHash } from "node:crypto";
import { logger as defaultLogger, serializeError } from "../../lib/logger.js";
import { getRedis as defaultGetRedis } from "../../lib/redis.js";

export const MANAGER_DASHBOARD_CACHE_KEY_PREFIX = "manager:dashboard";
export const MANAGER_DASHBOARD_CACHE_TTL_SECONDS = 60;

const CACHE_KEY_FIELDS = Object.freeze([
    "hotelId",
    "unitId",
    "roomTypeId",
    "from",
    "to",
    "today",
]);

export function buildManagerDashboardCacheKey(userId, query) {
    const fingerprint = CACHE_KEY_FIELDS.map((field) => query[field] ?? null);
    const hash = createHash("sha256")
        .update(JSON.stringify(fingerprint))
        .digest("hex");
    return `${MANAGER_DASHBOARD_CACHE_KEY_PREFIX}:${userId}:${hash}`;
}

export function createManagerDashboardCache({
    getRedis = defaultGetRedis,
    logger = defaultLogger,
    ttlSeconds = MANAGER_DASHBOARD_CACHE_TTL_SECONDS,
} = {}) {
    async function read(userId, query) {
        try {
            const redis = await getRedis();
            const value = await redis.get(
                buildManagerDashboardCacheKey(userId, query),
            );
            if (value === null) {
                return { isHit: false };
            }
            return { isHit: true, dashboard: JSON.parse(value) };
        } catch (error) {
            logger.warn("Manager dashboard cache read failed", {
                error: serializeError(error),
            });
            return { isHit: false };
        }
    }

    async function write(userId, query, dashboard) {
        try {
            const redis = await getRedis();
            await redis.set(
                buildManagerDashboardCacheKey(userId, query),
                JSON.stringify(dashboard),
                { expiration: { type: "EX", value: ttlSeconds } },
            );
        } catch (error) {
            logger.warn("Manager dashboard cache write failed", {
                error: serializeError(error),
            });
        }
    }

    return Object.freeze({ read, write });
}

export const managerDashboardCache = createManagerDashboardCache();
