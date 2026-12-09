import { REFUND_STATUSES } from "../constants/payment.js";
import { ROOM_STATUSES } from "../constants/room-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { OCCUPYING_ROOM_STATUSES } from "./manager-dashboard-repository.js";
import {
    dateToCalendarDate,
    zonedDateTimeToDate,
} from "../utils/calendar-date.js";

const BLOCK_FIELDS = Object.freeze({ startAt: true, endAt: true });

function nextCalendarDate(date) {
    return new Date(date.getTime() + 24 * 60 * 60 * 1000);
}

function getBusinessDayRange(date) {
    const from = dateToCalendarDate(date);
    const to = dateToCalendarDate(nextCalendarDate(date));
    return {
        from: zonedDateTimeToDate(from, "00:00", BUSINESS_TIME_ZONE),
        to: zonedDateTimeToDate(to, "00:00", BUSINESS_TIME_ZONE),
    };
}

export function createAnalyticsAggregationRepository(getClient = getPrisma) {
    return Object.freeze({
        listHotels(client = getClient()) {
            return client.hotel.findMany({
                select: { id: true },
            });
        },

        listRoomTypes(client = getClient()) {
            return client.roomType.findMany({
                select: { id: true, hotelId: true },
            });
        },

        listCapacityUnits(date, client = getClient()) {
            const { from: checkIn, to: checkOut } = getBusinessDayRange(date);
            const range = { checkIn, checkOut };
            const overlap = buildOverlapWhere(range);
            return client.hotelUnit.findMany({
                select: {
                    id: true,
                    hotelId: true,
                    blocks: { where: overlap, select: BLOCK_FIELDS },
                    rooms: {
                        where: {
                            isActive: true,
                            status: ROOM_STATUSES.AVAILABLE,
                            roomType: { isActive: true },
                        },
                        select: {
                            id: true,
                            roomTypeId: true,
                            blocks: { where: overlap, select: BLOCK_FIELDS },
                        },
                    },
                },
            });
        },

        listReservationItems(date, client = getClient()) {
            return client.reservationRoom.findMany({
                where: { reservation: { checkIn: date } },
                select: {
                    reservationId: true,
                    status: true,
                    grossAmount: true,
                    platformCommission: true,
                    serviceFee: true,
                    room: {
                        select: {
                            unitId: true,
                            roomTypeId: true,
                            unit: { select: { hotelId: true } },
                        },
                    },
                },
            });
        },

        listSoldNights(date, client = getClient()) {
            return client.reservationRoomNight.findMany({
                where: {
                    stayDate: date,
                    reservationRoom: {
                        status: { in: OCCUPYING_ROOM_STATUSES },
                    },
                },
                select: {
                    reservationRoom: {
                        select: {
                            room: {
                                select: {
                                    unitId: true,
                                    roomTypeId: true,
                                    unit: { select: { hotelId: true } },
                                },
                            },
                        },
                    },
                },
            });
        },

        async listCompletedRefunds(date, client = getClient()) {
            const { from, to } = getBusinessDayRange(date);
            const refunds = await client.refund.findMany({
                where: {
                    status: REFUND_STATUSES.COMPLETED,
                    updatedAt: { gte: from, lt: to },
                },
                select: {
                    amount: true,
                    reservationRoom: {
                        select: {
                            room: {
                                select: {
                                    unitId: true,
                                    roomTypeId: true,
                                    unit: { select: { hotelId: true } },
                                },
                            },
                        },
                    },
                },
            });
            return refunds;
        },

        async hasMetricsForDate(date, client = getClient()) {
            return (await client.dailyMetric.count({ where: { date } })) > 0;
        },

        upsertDailyMetrics(date, metrics, client = getClient()) {
            return Promise.all(
                metrics.map(({ scopeKey, ...values }) =>
                    client.dailyMetric.upsert({
                        where: { date_scopeKey: { date, scopeKey } },
                        create: { date, scopeKey, ...values },
                        update: values,
                    }),
                ),
            );
        },
    });
}

export const analyticsAggregationRepository =
    createAnalyticsAggregationRepository();
