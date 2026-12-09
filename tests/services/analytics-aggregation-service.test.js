import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAnalyticsAggregationService } from "../../src/services/analytics-aggregation-service.js";

const DATE = new Date("2026-12-07T00:00:00.000Z");
const UNIT = {
    id: "unit-1",
    hotelId: "hotel-1",
    blocks: [],
    rooms: [{ id: "room-1", roomTypeId: "type-1", blocks: [] }],
};

function createContext() {
    const storedMetrics = new Map();
    const repository = {
        hasMetricsForDate: vi.fn(async (date) =>
            [...storedMetrics.keys()].some((key) =>
                key.startsWith(`${date.toISOString()}|`),
            ),
        ),
        listHotels: vi.fn(async () => [{ id: "hotel-1" }]),
        listRoomTypes: vi.fn(async () => [
            { id: "type-1", hotelId: "hotel-1" },
        ]),
        listCapacityUnits: vi.fn(async () => [UNIT]),
        listReservationItems: vi.fn(async () => []),
        listSoldNights: vi.fn(async () => []),
        listCompletedRefunds: vi.fn(async () => []),
        upsertDailyMetrics: vi.fn(async (date, metrics) => {
            for (const metric of metrics) {
                storedMetrics.set(
                    `${date.toISOString()}|${metric.scopeKey}`,
                    metric,
                );
            }
        }),
    };
    const searchRepository = {
        countImpressionsByUnit: vi.fn(async () => [
            { unitId: "unit-1", _count: { _all: 7 } },
        ]),
        countClicksByUnit: vi.fn(async () => [
            { unitId: "unit-1", _count: { _all: 3 } },
        ]),
        countFavoritesByHotel: vi.fn(async () => [
            { hotelId: "hotel-1", _count: { _all: 2 } },
        ]),
        countFavoritesByRoom: vi.fn(async () => [
            { unitId: "unit-1", _count: { favorites: 4 } },
        ]),
    };
    const redis = { set: vi.fn(async () => "OK") };
    const transactionRunner = {
        run: vi.fn(async (operation) => operation({ transaction: true })),
    };
    const service = createAnalyticsAggregationService({
        analyticsAggregationRepository: repository,
        searchRepository,
        transactionRunner,
        getRedis: vi.fn(async () => redis),
        clock: () => new Date("2026-12-09T02:30:00.000Z"),
    });
    return {
        service,
        repository,
        searchRepository,
        redis,
        transactionRunner,
        storedMetrics,
    };
}

describe("analytics aggregation service", () => {
    let context;

    beforeEach(() => {
        context = createContext();
    });

    it("aggregates only the previous Sao Paulo civil day and upserts idempotently", async () => {
        expect(await context.service.shouldAggregatePreviousDay()).toBe(true);

        const first = await context.service.aggregatePreviousDay();
        const rowCount = context.storedMetrics.size;
        const second = await context.service.aggregatePreviousDay();

        expect(first).toEqual({ date: DATE, scopes: 5 });
        expect(second).toEqual(first);
        expect(context.repository.listReservationItems).toHaveBeenCalledWith(
            DATE,
        );
        expect(context.repository.listSoldNights).toHaveBeenCalledWith(DATE);
        expect(context.repository.upsertDailyMetrics).toHaveBeenCalledTimes(2);
        expect(context.storedMetrics.size).toBe(rowCount);
        expect(
            [...context.storedMetrics.values()].every(
                ({ date }) => date.getTime() === DATE.getTime(),
            ),
        ).toBe(true);
        expect(await context.service.shouldAggregatePreviousDay()).toBe(false);
    });

    it("rebuilds all Redis counters from MySQL aggregates", async () => {
        await context.service.aggregatePreviousDay();

        expect(context.redis.set).toHaveBeenCalledWith(
            "search:impressions:unit-1",
            "7",
            { EX: 172800 },
        );
        expect(context.redis.set).toHaveBeenCalledWith(
            "search:clicks:unit-1",
            "3",
            { EX: 172800 },
        );
        expect(context.redis.set).toHaveBeenCalledWith(
            "search:favorites:unit-1",
            "6",
            { EX: 172800 },
        );
        expect(
            context.searchRepository.countImpressionsByUnit,
        ).toHaveBeenCalledWith(["unit-1"]);
    });
});
