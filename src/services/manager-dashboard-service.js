import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { managerDashboardCache as defaultManagerDashboardCache } from "../modules/dashboard/manager-dashboard-cache.js";
import {
    computeAverageTicket,
    computeOccupancy,
    computeRate,
    presentRevenue,
    resolveDefaultPeriod,
} from "../modules/dashboard/manager-dashboard-rules.js";
import { evaluateUnitNights } from "../modules/dashboard/unit-night-capacity.js";
import { canManageHotel } from "../modules/hotels/hotel-access.js";
import { presentAggregateRating } from "../modules/reviews/review-rating.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import {
    managerDashboardRepository as defaultManagerDashboardRepository,
    REVENUE_ROOM_STATUSES,
} from "../repositories/manager-dashboard-repository.js";
import { roomTypeRepository as defaultRoomTypeRepository } from "../repositories/room-type-repository.js";
import { unitRepository as defaultUnitRepository } from "../repositories/unit-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";
import { Decimal } from "../generated/prisma/internal/prismaNamespace.ts";

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    );
}

function createUnitNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.UNIT_NOT_FOUND,
        "Unidade não encontrada.",
    );
}

function createRoomTypeNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.ROOM_TYPE_NOT_FOUND,
        "Tipo de acomodação não encontrado.",
    );
}

function belongsToFilteredHotel(item, hotelId) {
    return !hotelId || item.hotelId === hotelId;
}

function summarizeStatuses(groups) {
    const countOf = (status) =>
        groups.find((group) => group.status === status)?._count._all ?? 0;
    let grossAmount = new Decimal(0);
    let platformCommission = new Decimal(0);
    for (const group of groups) {
        if (!REVENUE_ROOM_STATUSES.includes(group.status)) {
            continue;
        }
        grossAmount = grossAmount.plus(group._sum.grossAmount ?? 0);
        platformCommission = platformCommission.plus(
            group._sum.platformCommission ?? 0,
        );
    }
    return {
        cancellations: countOf(RESERVATION_ROOM_STATUSES.CANCELLED),
        noShows: countOf(RESERVATION_ROOM_STATUSES.NO_SHOW),
        grossAmount,
        platformCommission,
    };
}

function buildTopRooms(groups, rooms) {
    const roomById = new Map(rooms.map((room) => [room.id, room]));
    return groups
        .filter((group) => roomById.has(group.roomId))
        .map((group) => {
            const room = roomById.get(group.roomId);
            return {
                roomId: room.id,
                number: room.number,
                roomTypeName: room.roomType.name,
                unitId: room.unit.id,
                unitName: room.unit.name,
                reservations: group._count.roomId,
            };
        });
}

function listPeriodDates(period) {
    const dates = [];
    const end = calendarDateToDate(period.to);
    const current = calendarDateToDate(period.from);
    while (current < end) {
        dates.push(dateToCalendarDate(current));
        current.setUTCDate(current.getUTCDate() + 1);
    }
    return dates;
}

function createDailyEntry(date) {
    return {
        date,
        grossAmount: new Decimal(0),
        platformCommission: new Decimal(0),
        reservationIds: new Set(),
        cancellations: 0,
        noShows: 0,
        soldNights: 0,
        availableNights: 0,
    };
}

function buildDailyAnalytics({ period, roomItems, soldNights, units }) {
    if (roomItems.length === 0 && soldNights.length === 0) {
        return [];
    }

    const dates = listPeriodDates(period);
    const entries = new Map(dates.map((date) => [date, createDailyEntry(date)]));

    for (const item of roomItems) {
        const date = dateToCalendarDate(item.reservation.checkIn);
        const entry = entries.get(date);
        if (!entry) {
            continue;
        }
        if (REVENUE_ROOM_STATUSES.includes(item.status)) {
            entry.grossAmount = entry.grossAmount.plus(item.grossAmount ?? 0);
            entry.platformCommission = entry.platformCommission.plus(
                item.platformCommission ?? 0,
            );
            entry.reservationIds.add(item.reservationId);
        }
        if (item.status === RESERVATION_ROOM_STATUSES.CANCELLED) {
            entry.cancellations += 1;
        }
        if (item.status === RESERVATION_ROOM_STATUSES.NO_SHOW) {
            entry.noShows += 1;
        }
    }

    const range = {
        checkIn: calendarDateToDate(period.from),
        checkOut: calendarDateToDate(period.to),
    };
    const occupancyByDate = new Map(
        dates.map((date) => [date, { soldNights: 0, availableNights: 0 }]),
    );
    for (const evaluation of evaluateUnitNights({ units, soldNights, range })) {
        const occupancy = occupancyByDate.get(evaluation.date);
        if (occupancy) {
            occupancy.soldNights += evaluation.occupied;
            occupancy.availableNights += evaluation.physicalCapacity;
        }
    }

    return dates.map((date) => {
        const entry = entries.get(date);
        const occupancy = occupancyByDate.get(date);
        const reservationCount = entry.reservationIds.size;
        const revenue = presentRevenue(
            entry.grossAmount,
            entry.platformCommission,
            reservationCount,
        );
        return {
            date,
            grossAmount: revenue.grossAmount,
            platformCommission: revenue.platformCommission,
            netAmount: revenue.netAmount,
            reservationCount,
            averageTicket: computeAverageTicket(
                entry.grossAmount,
                reservationCount,
            ),
            cancellations: entry.cancellations,
            noShows: entry.noShows,
            soldNights: occupancy.soldNights,
            availableNights: occupancy.availableNights,
            occupancyRate: computeRate(
                occupancy.soldNights,
                occupancy.availableNights,
            ),
        };
    });
}

export function createManagerDashboardService({
    managerDashboardRepository = defaultManagerDashboardRepository,
    hotelRepository = defaultHotelRepository,
    unitRepository = defaultUnitRepository,
    roomTypeRepository = defaultRoomTypeRepository,
    cache = defaultManagerDashboardCache,
    clock = () => new Date(),
} = {}) {
    async function assertHotelAccess(user, hotelId) {
        if (!hotelId) {
            return;
        }
        const hotel = await hotelRepository.findById(hotelId);
        if (!hotel || !canManageHotel(user, hotel)) {
            throw createHotelNotFoundError();
        }
    }

    async function assertUnitAccess(user, { hotelId, unitId }) {
        if (!unitId) {
            return;
        }
        const unit = await unitRepository.findByIdWithHotel(unitId);
        if (
            !unit ||
            !canManageHotel(user, unit.hotel) ||
            !belongsToFilteredHotel(unit, hotelId)
        ) {
            throw createUnitNotFoundError();
        }
    }

    async function assertRoomTypeAccess(user, { hotelId, roomTypeId }) {
        if (!roomTypeId) {
            return;
        }
        const roomType = await roomTypeRepository.findByIdWithHotel(roomTypeId);
        if (
            !roomType ||
            !canManageHotel(user, roomType.hotel) ||
            !belongsToFilteredHotel(roomType, hotelId)
        ) {
            throw createRoomTypeNotFoundError();
        }
    }

    async function loadDashboard(scope, period, today, now, includeDaily) {
        const range = {
            checkIn: calendarDateToDate(period.from),
            checkOut: calendarDateToDate(period.to),
        };
        const [
            statusGroups,
            reservationsCount,
            pendingPayments,
            checkInsToday,
            topRoomGroups,
            soldNights,
            units,
            reviewSummary,
            analyticsRoomItems,
        ] = await Promise.all([
            managerDashboardRepository.groupRoomsByStatus(scope, range),
            managerDashboardRepository.countReservations(
                scope,
                range,
                REVENUE_ROOM_STATUSES,
            ),
            managerDashboardRepository.countPendingPayments(scope, range, now),
            managerDashboardRepository.countCheckIns(
                scope,
                calendarDateToDate(today),
            ),
            managerDashboardRepository.groupTopRooms(scope, range),
            managerDashboardRepository.listSoldNights(scope, range),
            managerDashboardRepository.findUnitCapacities(scope, range),
            managerDashboardRepository.summarizeReviews(scope),
            includeDaily
                ? managerDashboardRepository.listAnalyticsRooms(scope, range)
                : Promise.resolve([]),
        ]);
        const topRooms =
            topRoomGroups.length === 0
                ? []
                : await managerDashboardRepository.findRoomLabels(
                      topRoomGroups.map((group) => group.roomId),
                  );
        const summary = summarizeStatuses(statusGroups);
        const occupancy = computeOccupancy({ units, soldNights, range });
        const dashboard = {
            period,
            filters: {
                hotelId: scope.hotelId ?? null,
                unitId: scope.unitId ?? null,
                roomTypeId: scope.roomTypeId ?? null,
            },
            reservations: {
                count: reservationsCount,
                cancellations: summary.cancellations,
                noShows: summary.noShows,
                pendingPayments,
                checkInsToday,
            },
            revenue: presentRevenue(
                summary.grossAmount,
                summary.platformCommission,
                reservationsCount,
            ),
            occupancy: {
                soldNights: occupancy.soldNights,
                availableNights: occupancy.availableNights,
                rate: occupancy.rate,
            },
            topRooms: buildTopRooms(topRoomGroups, topRooms),
            reviews: presentAggregateRating(reviewSummary),
            overbooking: { alerts: occupancy.overbookingAlerts },
        };
        if (includeDaily) {
            dashboard.daily = buildDailyAnalytics({
                period,
                roomItems: analyticsRoomItems,
                soldNights,
                units,
            });
        }
        return dashboard;
    }

    async function getDashboard(user, query, { includeDaily = false } = {}) {
        const { hotelId, unitId, roomTypeId } = query;
        await assertHotelAccess(user, hotelId);
        await assertUnitAccess(user, { hotelId, unitId });
        await assertRoomTypeAccess(user, { hotelId, roomTypeId });
        const now = clock();
        const today = getCalendarDateInTimeZone(now, BUSINESS_TIME_ZONE);
        const period =
            query.from && query.to
                ? { from: query.from, to: query.to }
                : resolveDefaultPeriod(today);
        const cacheQuery = { hotelId, unitId, roomTypeId, ...period, today };
        const cached = await cache.read(user.id, cacheQuery);
        if (cached.isHit) {
            if (includeDaily && !Array.isArray(cached.dashboard.daily)) {
                const scope = { userId: user.id, hotelId, unitId, roomTypeId };
                const range = {
                    checkIn: calendarDateToDate(period.from),
                    checkOut: calendarDateToDate(period.to),
                };
                const [roomItems, soldNights, units] = await Promise.all([
                    managerDashboardRepository.listAnalyticsRooms(
                        scope,
                        range,
                    ),
                    managerDashboardRepository.listSoldNights(scope, range),
                    managerDashboardRepository.findUnitCapacities(
                        scope,
                        range,
                    ),
                ]);
                return {
                    ...cached.dashboard,
                    daily: buildDailyAnalytics({
                        period,
                        roomItems,
                        soldNights,
                        units,
                    }),
                };
            }
            return cached.dashboard;
        }
        const scope = { userId: user.id, hotelId, unitId, roomTypeId };
        const dashboard = await loadDashboard(
            scope,
            period,
            today,
            now,
            includeDaily,
        );
        const cacheDashboard = { ...dashboard };
        delete cacheDashboard.daily;
        await cache.write(user.id, cacheQuery, cacheDashboard);
        return dashboard;
    }

    async function getAnalyticsDashboard(user, query) {
        return getDashboard(user, query, { includeDaily: true });
    }

    return Object.freeze({ getAnalyticsDashboard, getDashboard });
}

export const managerDashboardService = createManagerDashboardService();
