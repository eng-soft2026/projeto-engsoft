import { describe, expect, it, vi } from "vitest";
import {
    MANAGER_DASHBOARD_CACHE_KEY_PREFIX,
    MANAGER_DASHBOARD_CACHE_TTL_SECONDS,
    buildManagerDashboardCacheKey,
    createManagerDashboardCache,
} from "../../../src/modules/dashboard/manager-dashboard-cache.js";
import { createFakeClock } from "../../helpers/factories/index.js";
import { createFakeRedis } from "../../helpers/fake-redis.js";

const USER_ID = "user-1";
const QUERY = Object.freeze({
    hotelId: "hotel-1",
    from: "2027-03-01",
    to: "2027-04-01",
    today: "2027-03-18",
});
const DASHBOARD = { reservations: { count: 3 } };

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function buildCache() {
    const clock = createFakeClock("2027-03-18T12:00:00.000Z");
    const redis = createFakeRedis({ now: clock.now });
    const logger = createFakeLogger();
    const cache = createManagerDashboardCache({
        getRedis: async () => redis,
        logger,
    });
    return { cache, clock, logger };
}

describe("buildManagerDashboardCacheKey", () => {
    it("separates managers and filters", () => {
        const key = buildManagerDashboardCacheKey(USER_ID, QUERY);

        expect(
            key.startsWith(`${MANAGER_DASHBOARD_CACHE_KEY_PREFIX}:${USER_ID}:`),
        ).toBe(true);
        expect(buildManagerDashboardCacheKey("user-2", QUERY)).not.toBe(key);
        expect(
            buildManagerDashboardCacheKey(USER_ID, {
                ...QUERY,
                unitId: "unit-1",
            }),
        ).not.toBe(key);
        expect(
            buildManagerDashboardCacheKey(USER_ID, {
                ...QUERY,
                today: "2027-03-19",
            }),
        ).not.toBe(key);
    });
});

describe("createManagerDashboardCache", () => {
    it("returns a written dashboard until the TTL expires", async () => {
        const { cache, clock } = buildCache();

        await cache.write(USER_ID, QUERY, DASHBOARD);

        await expect(cache.read(USER_ID, QUERY)).resolves.toEqual({
            isHit: true,
            dashboard: DASHBOARD,
        });
        clock.advance({ seconds: MANAGER_DASHBOARD_CACHE_TTL_SECONDS });
        await expect(cache.read(USER_ID, QUERY)).resolves.toEqual({
            isHit: false,
        });
    });

    it("fails open when Redis is unavailable", async () => {
        const logger = createFakeLogger();
        const cache = createManagerDashboardCache({
            getRedis: async () => {
                throw new Error("redis down");
            },
            logger,
        });

        await expect(cache.read(USER_ID, QUERY)).resolves.toEqual({
            isHit: false,
        });
        await expect(
            cache.write(USER_ID, QUERY, DASHBOARD),
        ).resolves.toBeUndefined();
        expect(logger.warn).toHaveBeenCalledTimes(2);
    });
});
