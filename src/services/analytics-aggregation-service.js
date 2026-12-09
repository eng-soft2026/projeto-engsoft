import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { getRedis as defaultGetRedis } from "../lib/redis.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { buildDailyMetricRows } from "../modules/dashboard/daily-metric-rules.js";
import { searchRepository as defaultSearchRepository } from "../repositories/search-repository.js";
import { analyticsAggregationRepository as defaultRepository } from "../repositories/analytics-aggregation-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const SEARCH_COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

function previousCalendarDate(value) {
    return dateToCalendarDate(
        new Date(calendarDateToDate(value).getTime() - MILLISECONDS_PER_DAY),
    );
}

function countByUnit(rows) {
    return new Map(rows.map(({ unitId, _count }) => [unitId, _count._all]));
}

function countByHotel(rows) {
    return new Map(rows.map(({ hotelId, _count }) => [hotelId, _count._all]));
}

function sumRoomFavorites(rows) {
    const totals = new Map();
    for (const { unitId, _count } of rows) {
        totals.set(unitId, (totals.get(unitId) ?? 0) + _count.favorites);
    }
    return totals;
}

export function getPreviousBusinessDay(now) {
    const today = getCalendarDateInTimeZone(now, BUSINESS_TIME_ZONE);
    return previousCalendarDate(today);
}

export function createAnalyticsAggregationService({
    analyticsAggregationRepository = defaultRepository,
    searchRepository = defaultSearchRepository,
    transactionRunner = defaultTransactionRunner,
    getRedis = defaultGetRedis,
    clock = () => new Date(),
} = {}) {
    async function loadSearchCounters(units) {
        const unitIds = units.map(({ id }) => id);
        const hotelIds = [...new Set(units.map(({ hotelId }) => hotelId))];
        const [impressions, clicks, hotelFavorites, roomFavorites] =
            await Promise.all([
                searchRepository.countImpressionsByUnit(unitIds),
                searchRepository.countClicksByUnit(unitIds),
                searchRepository.countFavoritesByHotel(hotelIds),
                searchRepository.countFavoritesByRoom(unitIds),
            ]);
        return {
            impressions: countByUnit(impressions),
            clicks: countByUnit(clicks),
            hotelFavorites: countByHotel(hotelFavorites),
            roomFavorites: sumRoomFavorites(roomFavorites),
        };
    }

    async function rebuildSearchCounters(units) {
        const [redis, counters] = await Promise.all([
            getRedis(),
            loadSearchCounters(units),
        ]);
        for (const unit of units) {
            const favorites =
                (counters.hotelFavorites.get(unit.hotelId) ?? 0) +
                (counters.roomFavorites.get(unit.id) ?? 0);
            await Promise.all([
                redis.set(
                    `search:impressions:${unit.id}`,
                    String(counters.impressions.get(unit.id) ?? 0),
                    { EX: SEARCH_COUNTER_TTL_SECONDS },
                ),
                redis.set(
                    `search:clicks:${unit.id}`,
                    String(counters.clicks.get(unit.id) ?? 0),
                    { EX: SEARCH_COUNTER_TTL_SECONDS },
                ),
                redis.set(`search:favorites:${unit.id}`, String(favorites), {
                    EX: SEARCH_COUNTER_TTL_SECONDS,
                }),
            ]);
        }
    }

    return Object.freeze({
        async shouldAggregatePreviousDay() {
            const date = calendarDateToDate(getPreviousBusinessDay(clock()));
            return !(await analyticsAggregationRepository.hasMetricsForDate(
                date,
            ));
        },

        async aggregatePreviousDay() {
            const date = calendarDateToDate(getPreviousBusinessDay(clock()));
            const [
                hotels,
                roomTypes,
                units,
                reservationItems,
                soldNights,
                refunds,
            ] = await Promise.all([
                analyticsAggregationRepository.listHotels(),
                analyticsAggregationRepository.listRoomTypes(),
                analyticsAggregationRepository.listCapacityUnits(date),
                analyticsAggregationRepository.listReservationItems(date),
                analyticsAggregationRepository.listSoldNights(date),
                analyticsAggregationRepository.listCompletedRefunds(date),
            ]);
            const metrics = buildDailyMetricRows({
                date,
                hotels,
                roomTypes,
                units,
                reservationItems,
                soldNights,
                refunds,
            });

            await transactionRunner.run((client) =>
                analyticsAggregationRepository.upsertDailyMetrics(
                    date,
                    metrics,
                    client,
                ),
            );
            await rebuildSearchCounters(units);
            return { date, scopes: metrics.length };
        },
    });
}

export const analyticsAggregationService = createAnalyticsAggregationService();
