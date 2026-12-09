import { REVIEW_REPORT_STATUSES } from "../constants/review.js";
import { ROOM_STATUSES } from "../constants/room-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { OCCUPYING_ROOM_STATUSES } from "./manager-dashboard-repository.js";

const BLOCK_PERIOD_FIELDS = Object.freeze({ startAt: true, endAt: true });

export function createAdminDashboardRepository(getClient = getPrisma) {
    return Object.freeze({
        groupNewUsersByRole(since, client = getClient()) {
            return client.user.groupBy({
                by: ["role"],
                where: { createdAt: { gte: since } },
                _count: { _all: true },
            });
        },

        groupHotelsByStatus(client = getClient()) {
            return client.hotel.groupBy({
                by: ["status"],
                _count: { _all: true },
            });
        },

        countPendingReviewReports(client = getClient()) {
            return client.reviewReport.count({
                where: { status: REVIEW_REPORT_STATUSES.PENDING },
            });
        },

        async listSoldNights(range, client = getClient()) {
            const nights = await client.reservationRoomNight.findMany({
                where: {
                    stayDate: { gte: range.checkIn, lt: range.checkOut },
                    reservationRoom: {
                        status: { in: OCCUPYING_ROOM_STATUSES },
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

        findUnitCapacities(unitIds, range, client = getClient()) {
            return findUnitCapacities(client, { id: { in: unitIds } }, range);
        },

        listUnitCapacities(range, client = getClient()) {
            return findUnitCapacities(client, {}, range);
        },

        listAnalyticsHotels(client = getClient()) {
            return client.hotel.findMany({
                select: { id: true, name: true },
                orderBy: [{ name: "asc" }, { id: "asc" }],
            });
        },

        listAnalyticsItems(range, client = getClient()) {
            return client.reservationRoom.findMany({
                where: {
                    reservation: {
                        checkIn: { gte: range.checkIn, lt: range.checkOut },
                    },
                },
                select: {
                    reservationId: true,
                    status: true,
                    grossAmount: true,
                    platformCommission: true,
                    serviceFee: true,
                    room: { select: { unit: { select: { hotelId: true } } } },
                },
            });
        },
    });
}

function findUnitCapacities(client, where, range) {
    const overlap = buildOverlapWhere(range);
    return client.hotelUnit.findMany({
        where,
        select: {
            id: true,
            name: true,
            hotel: { select: { id: true, name: true } },
            blocks: { where: overlap, select: BLOCK_PERIOD_FIELDS },
            rooms: {
                where: {
                    isActive: true,
                    status: ROOM_STATUSES.AVAILABLE,
                    roomType: { isActive: true },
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
    });
}

export const adminDashboardRepository = createAdminDashboardRepository();
