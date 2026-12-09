import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { ROOM_STATUSES } from "../constants/room-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { VISIBLE_REVIEW_WHERE } from "./review-repository.js";

export const TOP_ROOMS_LIMIT = 5;

export const REVENUE_ROOM_STATUSES = Object.freeze([
    RESERVATION_ROOM_STATUSES.CONFIRMED,
    RESERVATION_ROOM_STATUSES.COMPLETED,
]);

export const OCCUPYING_ROOM_STATUSES = Object.freeze([
    RESERVATION_ROOM_STATUSES.CONFIRMED,
    RESERVATION_ROOM_STATUSES.COMPLETED,
    RESERVATION_ROOM_STATUSES.NO_SHOW,
]);

export const DAILY_ANALYTICS_ROOM_STATUSES = Object.freeze([
    ...REVENUE_ROOM_STATUSES,
    RESERVATION_ROOM_STATUSES.CANCELLED,
    RESERVATION_ROOM_STATUSES.NO_SHOW,
]);

const BLOCK_PERIOD_FIELDS = Object.freeze({ startAt: true, endAt: true });

export function buildManagedHotelWhere({ userId, hotelId }) {
    return {
        OR: [{ ownerUserId: userId }, { managers: { some: { userId } } }],
        ...(hotelId ? { id: hotelId } : {}),
    };
}

export function buildManagedRoomWhere(scope) {
    return {
        unit: {
            hotel: buildManagedHotelWhere(scope),
            ...(scope.unitId ? { id: scope.unitId } : {}),
        },
        ...(scope.roomTypeId ? { roomTypeId: scope.roomTypeId } : {}),
    };
}

function buildCheckInWithin(range) {
    return { checkIn: { gte: range.checkIn, lt: range.checkOut } };
}

export function createManagerDashboardRepository(getClient = getPrisma) {
    return Object.freeze({
        groupRoomsByStatus(scope, range, client = getClient()) {
            return client.reservationRoom.groupBy({
                by: ["status"],
                where: {
                    room: buildManagedRoomWhere(scope),
                    reservation: buildCheckInWithin(range),
                },
                _count: { _all: true },
                _sum: { grossAmount: true, platformCommission: true },
            });
        },

        listAnalyticsRooms(scope, range, client = getClient()) {
            return client.reservationRoom.findMany({
                where: {
                    status: { in: DAILY_ANALYTICS_ROOM_STATUSES },
                    room: buildManagedRoomWhere(scope),
                    reservation: buildCheckInWithin(range),
                },
                select: {
                    status: true,
                    grossAmount: true,
                    platformCommission: true,
                    reservationId: true,
                    reservation: { select: { checkIn: true } },
                },
            });
        },

        countReservations(scope, range, statuses, client = getClient()) {
            return client.reservation.count({
                where: {
                    ...buildCheckInWithin(range),
                    rooms: {
                        some: {
                            status: { in: statuses },
                            room: buildManagedRoomWhere(scope),
                        },
                    },
                },
            });
        },

        countPendingPayments(scope, range, now, client = getClient()) {
            return client.reservationRoom.count({
                where: {
                    status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
                    room: buildManagedRoomWhere(scope),
                    reservation: {
                        ...buildCheckInWithin(range),
                        holdExpiresAt: { gt: now },
                    },
                },
            });
        },

        countCheckIns(scope, date, client = getClient()) {
            return client.reservationRoom.count({
                where: {
                    status: RESERVATION_ROOM_STATUSES.CONFIRMED,
                    room: buildManagedRoomWhere(scope),
                    reservation: { checkIn: date },
                },
            });
        },

        groupTopRooms(scope, range, client = getClient()) {
            return client.reservationRoom.groupBy({
                by: ["roomId"],
                where: {
                    status: { in: OCCUPYING_ROOM_STATUSES },
                    room: buildManagedRoomWhere(scope),
                    reservation: buildCheckInWithin(range),
                },
                _count: { roomId: true },
                orderBy: [{ _count: { roomId: "desc" } }, { roomId: "asc" }],
                take: TOP_ROOMS_LIMIT,
            });
        },

        summarizeReviews(scope, client = getClient()) {
            return client.review.aggregate({
                where: {
                    ...VISIBLE_REVIEW_WHERE,
                    reservationRoom: { room: buildManagedRoomWhere(scope) },
                },
                _avg: { overallScore: true },
                _count: { _all: true },
            });
        },

        findRoomLabels(roomIds, client = getClient()) {
            return client.room.findMany({
                where: { id: { in: roomIds } },
                select: {
                    id: true,
                    number: true,
                    roomType: { select: { name: true } },
                    unit: { select: { id: true, name: true } },
                },
            });
        },

        async listSoldNights(scope, range, client = getClient()) {
            const nights = await client.reservationRoomNight.findMany({
                where: {
                    stayDate: { gte: range.checkIn, lt: range.checkOut },
                    reservationRoom: {
                        status: { in: OCCUPYING_ROOM_STATUSES },
                        room: buildManagedRoomWhere(scope),
                    },
                },
                select: {
                    stayDate: true,
                    reservationRoom: {
                        select: { room: { select: { unitId: true } } },
                    },
                },
            });
            return nights.map((night) => ({
                unitId: night.reservationRoom.room.unitId,
                stayDate: night.stayDate,
            }));
        },

        findUnitCapacities(scope, range, client = getClient()) {
            const overlap = buildOverlapWhere(range);
            return client.hotelUnit.findMany({
                where: {
                    hotel: buildManagedHotelWhere(scope),
                    ...(scope.unitId ? { id: scope.unitId } : {}),
                },
                select: {
                    id: true,
                    name: true,
                    blocks: { where: overlap, select: BLOCK_PERIOD_FIELDS },
                    rooms: {
                        where: {
                            isActive: true,
                            status: ROOM_STATUSES.AVAILABLE,
                            roomType: { isActive: true },
                            ...(scope.roomTypeId
                                ? { roomTypeId: scope.roomTypeId }
                                : {}),
                        },
                        select: {
                            id: true,
                            blocks: {
                                where: overlap,
                                select: BLOCK_PERIOD_FIELDS,
                            },
                        },
                    },
                },
                orderBy: { name: "asc" },
            });
        },
    });
}

export const managerDashboardRepository = createManagerDashboardRepository();
