import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { Decimal } from "../generated/prisma/internal/prismaNamespace.ts";
import { ForbiddenError } from "../lib/errors.js";
import {
    computeOccupancy,
    presentRevenue,
    resolveDefaultPeriod,
} from "../modules/dashboard/manager-dashboard-rules.js";
import { adminDashboardRepository as defaultRepository } from "../repositories/admin-dashboard-repository.js";
import { REVENUE_ROOM_STATUSES } from "../repositories/manager-dashboard-repository.js";
import {
    calendarDateToDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";
import { toDecimalString } from "../utils/money.js";
import { adminDashboardService as defaultDashboardService } from "./admin-dashboard-service.js";

function summarizeMetrics(items, units, soldNights, range) {
    const reservations = new Set();
    let cancellations = 0;
    let noShows = 0;
    let grossAmount = new Decimal(0);
    let platformCommission = new Decimal(0);
    let serviceFee = new Decimal(0);

    for (const item of items) {
        if (item.status === RESERVATION_ROOM_STATUSES.CANCELLED) {
            cancellations += 1;
        }
        if (item.status === RESERVATION_ROOM_STATUSES.NO_SHOW) {
            noShows += 1;
        }
        if (REVENUE_ROOM_STATUSES.includes(item.status)) {
            reservations.add(item.reservationId);
            grossAmount = grossAmount.plus(item.grossAmount);
            platformCommission = platformCommission.plus(
                item.platformCommission,
            );
            serviceFee = serviceFee.plus(item.serviceFee);
        }
    }

    const {
        soldNights: sold,
        availableNights,
        rate,
    } = computeOccupancy({
        units,
        soldNights,
        range,
    });
    return {
        reservations: { count: reservations.size, cancellations, noShows },
        revenue: {
            ...presentRevenue(
                grossAmount,
                platformCommission,
                reservations.size,
            ),
            serviceFee: toDecimalString(serviceFee),
        },
        occupancy: { soldNights: sold, availableNights, rate },
        refunds: null,
    };
}

export function createAdminAnalyticsService({
    adminDashboardRepository = defaultRepository,
    adminDashboardService = defaultDashboardService,
    clock = () => new Date(),
} = {}) {
    async function getAnalytics(admin, query) {
        if (admin.role !== USER_ROLES.ADMIN) {
            throw new ForbiddenError("Acesso restrito a administradores.");
        }

        const now = clock();
        const period =
            query.from && query.to
                ? { from: query.from, to: query.to }
                : resolveDefaultPeriod(
                      getCalendarDateInTimeZone(now, BUSINESS_TIME_ZONE),
                  );
        const range = {
            checkIn: calendarDateToDate(period.from),
            checkOut: calendarDateToDate(period.to),
        };

        const [hotels, items, units, soldNights, dashboard] = await Promise.all(
            [
                adminDashboardRepository.listAnalyticsHotels(),
                adminDashboardRepository.listAnalyticsItems(range),
                adminDashboardRepository.listUnitCapacities(range),
                adminDashboardRepository.listSoldNights(range),
                adminDashboardService.getDashboard(now),
            ],
        );

        const hotelByUnit = new Map(
            units.map((unit) => [unit.id, unit.hotel.id]),
        );
        const itemsByHotel = Map.groupBy(
            items,
            (item) => item.room.unit.hotelId,
        );
        const unitsByHotel = Map.groupBy(units, (unit) => unit.hotel.id);
        const nightsByHotel = Map.groupBy(soldNights, (night) =>
            hotelByUnit.get(night.unitId),
        );
        const alertsByHotel = Map.groupBy(
            dashboard.overbooking.alerts,
            (alert) => alert.hotelId,
        );

        return {
            period,
            global: {
                ...summarizeMetrics(items, units, soldNights, range),
                ...dashboard,
            },
            byHotel: hotels.map((hotel) => ({
                hotelId: hotel.id,
                hotelName: hotel.name,
                ...summarizeMetrics(
                    itemsByHotel.get(hotel.id) ?? [],
                    unitsByHotel.get(hotel.id) ?? [],
                    nightsByHotel.get(hotel.id) ?? [],
                    range,
                ),
                overbooking: {
                    period: dashboard.overbooking.period,
                    alerts: alertsByHotel.get(hotel.id) ?? [],
                },
            })),
        };
    }

    return Object.freeze({ getAnalytics });
}

export const adminAnalyticsService = createAdminAnalyticsService();
