import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../constants/reservation-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import {
    REMINDABLE_RESERVATION_STATUSES,
    REMINDABLE_ROOM_STATUS,
} from "../modules/reservations/checkin-reminder-rules.js";
import { EXPIRABLE_STATUSES } from "../modules/reservations/expiration-rules.js";
import {
    ENDED_STATUSES,
    RESERVATION_TABS,
    STAY_STATUSES,
} from "../modules/reservations/reservation-tabs.js";
import { PUBLIC_UNIT_WHERE } from "./public-catalog-repository.js";

const BOOKING_ROOM_FIELDS = Object.freeze({
    id: true,
    number: true,
    roomType: { select: { name: true, maxGuests: true } },
    unit: { select: { id: true, name: true, checkInTime: true } },
});

const MONEY_FIELDS = Object.freeze({
    subtotalAmount: true,
    discountAmount: true,
    grossAmount: true,
    serviceFee: true,
    platformCommission: true,
});

export const RESERVATION_FIELDS = Object.freeze({
    id: true,
    userId: true,
    code: true,
    status: true,
    checkIn: true,
    checkOut: true,
    holdExpiresAt: true,
    ...MONEY_FIELDS,
    totalAmount: true,
    createdAt: true,
    rooms: {
        select: {
            id: true,
            roomId: true,
            roomNumberSnapshot: true,
            roomTypeNameSnapshot: true,
            unitNameSnapshot: true,
            basePriceSnapshot: true,
            ...MONEY_FIELDS,
            totalPrice: true,
            status: true,
            nights: {
                select: {
                    stayDate: true,
                    appliedPrice: true,
                    priceSource: true,
                },
                orderBy: { stayDate: "asc" },
            },
            guests: {
                where: { replacedAt: null },
                select: { id: true, fullName: true, birthDate: true },
                orderBy: { createdAt: "asc" },
            },
        },
        orderBy: { roomNumberSnapshot: "asc" },
    },
});

const RESERVATION_UNIT_FIELDS = Object.freeze({
    room: {
        select: {
            unit: {
                select: {
                    id: true,
                    name: true,
                    checkInTime: true,
                    checkOutTime: true,
                    hotel: {
                        select: {
                            id: true,
                            name: true,
                            ownerUserId: true,
                            managers: { select: { userId: true } },
                        },
                    },
                },
            },
        },
    },
});

const RESERVATION_DETAIL_FIELDS = Object.freeze({
    ...RESERVATION_FIELDS,
    rooms: {
        ...RESERVATION_FIELDS.rooms,
        select: {
            ...RESERVATION_FIELDS.rooms.select,
            ...RESERVATION_UNIT_FIELDS,
            review: { select: { id: true } },
        },
    },
});

const RESERVATION_CANCELLATION_FIELDS = Object.freeze({
    id: true,
    userId: true,
    status: true,
    checkIn: true,
    rooms: {
        select: {
            id: true,
            status: true,
            totalPrice: true,
            createdAt: true,
            room: {
                select: {
                    unit: {
                        select: {
                            id: true,
                            checkInTime: true,
                            hotel: {
                                select: {
                                    id: true,
                                    ownerUserId: true,
                                    managers: { select: { userId: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
        orderBy: { roomNumberSnapshot: "asc" },
    },
});

const RESERVATION_EXPIRATION_FIELDS = Object.freeze({
    id: true,
    status: true,
    holdExpiresAt: true,
    rooms: {
        select: { status: true, room: { select: { unitId: true } } },
    },
});

const RESERVATION_CHECKIN_REMINDER_FIELDS = Object.freeze({
    id: true,
    userId: true,
    code: true,
    checkIn: true,
    checkOut: true,
    totalAmount: true,
    rooms: {
        where: { status: REMINDABLE_ROOM_STATUS },
        select: {
            room: {
                select: {
                    unit: {
                        select: {
                            checkInTime: true,
                            hotel: { select: { name: true } },
                            address: {
                                select: {
                                    street: true,
                                    number: true,
                                    complement: true,
                                    neighborhood: true,
                                    city: true,
                                    state: true,
                                },
                            },
                        },
                    },
                },
            },
        },
        orderBy: { id: "asc" },
        take: 1,
    },
});

const RESERVATION_PAYMENT_FIELDS = Object.freeze({
    id: true,
    userId: true,
    status: true,
    holdExpiresAt: true,
    grossAmount: true,
    totalAmount: true,
});

const RESERVATION_SETTLEMENT_FIELDS = Object.freeze({
    id: true,
    status: true,
    holdExpiresAt: true,
    totalAmount: true,
    checkIn: true,
    checkOut: true,
    rooms: {
        select: {
            id: true,
            roomId: true,
            status: true,
            totalPrice: true,
            createdAt: true,
            cancelledAt: true,
        },
        orderBy: { id: "asc" },
    },
});

const RESERVATION_STATUS_CHANGE_FIELDS = Object.freeze({
    id: true,
    status: true,
    checkIn: true,
    checkOut: true,
    rooms: {
        select: {
            id: true,
            status: true,
            room: {
                select: {
                    unit: {
                        select: {
                            id: true,
                            checkInTime: true,
                            checkOutTime: true,
                            hotel: {
                                select: {
                                    id: true,
                                    ownerUserId: true,
                                    managers: { select: { userId: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
        orderBy: { roomNumberSnapshot: "asc" },
    },
});

const RESERVATION_CHANGE_FIELDS = Object.freeze({
    id: true,
    userId: true,
    status: true,
    checkIn: true,
    rooms: {
        select: {
            id: true,
            roomId: true,
            roomNumberSnapshot: true,
            status: true,
            totalPrice: true,
            createdAt: true,
            room: {
                select: {
                    roomType: { select: { maxGuests: true } },
                    unit: { select: { id: true, checkInTime: true } },
                },
            },
        },
        orderBy: { roomNumberSnapshot: "asc" },
    },
});

const RESERVATION_AUDIT_FIELDS = Object.freeze({
    status: true,
    checkIn: true,
    checkOut: true,
    totalAmount: true,
    rooms: {
        select: {
            roomId: true,
            status: true,
            _count: { select: { guests: { where: { replacedAt: null } } } },
        },
        orderBy: { roomNumberSnapshot: "asc" },
    },
});

export const CANCELLABLE_ROOM_STATUSES = Object.freeze([
    RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
    RESERVATION_ROOM_STATUSES.CONFIRMED,
]);

const RESERVATION_SUMMARY_FIELDS = Object.freeze({
    id: true,
    code: true,
    status: true,
    checkIn: true,
    checkOut: true,
    holdExpiresAt: true,
    totalAmount: true,
    createdAt: true,
    _count: { select: { rooms: true } },
    rooms: {
        select: {
            room: {
                select: {
                    unit: {
                        select: {
                            id: true,
                            name: true,
                            hotel: { select: { id: true, name: true } },
                        },
                    },
                },
            },
        },
        orderBy: { roomNumberSnapshot: "asc" },
        take: 1,
    },
});

const ADMIN_RESERVATION_SUMMARY_FIELDS = Object.freeze({
    ...RESERVATION_SUMMARY_FIELDS,
    user: { select: { id: true, name: true, email: true } },
});

const CUSTOMER_LIST_ORDER = Object.freeze([
    { createdAt: "desc" },
    { id: "desc" },
]);

const CUSTOMER_TAB_ORDERS = Object.freeze({
    [RESERVATION_TABS.UPCOMING]: Object.freeze([
        { checkIn: "asc" },
        { id: "asc" },
    ]),
    [RESERVATION_TABS.PAST]: Object.freeze([
        { checkIn: "desc" },
        { id: "desc" },
    ]),
    [RESERVATION_TABS.CANCELLED]: CUSTOMER_LIST_ORDER,
});

const HOTEL_LIST_ORDER = Object.freeze([{ checkIn: "asc" }, { id: "asc" }]);

function buildCustomerTabWhere({ tab, today, now }) {
    if (tab === RESERVATION_TABS.UPCOMING) {
        return {
            OR: [
                { status: { in: STAY_STATUSES }, checkOut: { gt: today } },
                {
                    status: RESERVATION_STATUSES.PENDING_PAYMENT,
                    holdExpiresAt: { gt: now },
                },
            ],
        };
    }
    if (tab === RESERVATION_TABS.PAST) {
        return {
            OR: [
                { status: { in: ENDED_STATUSES } },
                { status: { in: STAY_STATUSES }, checkOut: { lte: today } },
            ],
        };
    }
    if (tab === RESERVATION_TABS.CANCELLED) {
        return {
            OR: [
                { status: RESERVATION_STATUSES.CANCELLED },
                {
                    status: RESERVATION_STATUSES.PENDING_PAYMENT,
                    OR: [
                        { holdExpiresAt: null },
                        { holdExpiresAt: { lte: now } },
                    ],
                },
            ],
        };
    }
    return {};
}

function buildCustomerWhere(userId, { status, ...tabFilter }) {
    return {
        userId,
        ...(status ? { status } : {}),
        ...buildCustomerTabWhere(tabFilter),
    };
}

function buildHotelWhere(hotelId, { status, unitId, from, to }) {
    return {
        rooms: {
            some: {
                room: { unit: { hotelId }, ...(unitId ? { unitId } : {}) },
            },
        },
        ...(status ? { status } : {}),
        ...(from && to ? { checkIn: { lt: to }, checkOut: { gt: from } } : {}),
    };
}

function buildAdminWhere({ status, code }) {
    return {
        ...(status ? { status } : {}),
        ...(code ? { code: { contains: code } } : {}),
    };
}

export function createReservationRepository(getClient = getPrisma) {
    return Object.freeze({
        findRoomsForBooking(roomIds, client = getClient()) {
            return client.room.findMany({
                where: { id: { in: roomIds }, unit: PUBLIC_UNIT_WHERE },
                select: BOOKING_ROOM_FIELDS,
                orderBy: { id: "asc" },
            });
        },

        findByHoldId(userId, holdId, client = getClient()) {
            return client.reservation.findFirst({
                where: { userId, holdId },
                select: RESERVATION_FIELDS,
            });
        },

        findByIdWithHotel(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_DETAIL_FIELDS,
            });
        },

        async lockForUpdate(id, client) {
            await client.$queryRaw`SELECT id FROM reservation WHERE id = ${id} FOR UPDATE`;
        },

        async listOverdueIds(now, limit, client = getClient()) {
            const reservations = await client.reservation.findMany({
                where: {
                    status: { in: [...EXPIRABLE_STATUSES] },
                    holdExpiresAt: { lte: now },
                    rooms: {
                        some: {
                            status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
                        },
                    },
                },
                select: { id: true },
                orderBy: [{ holdExpiresAt: "asc" }, { id: "asc" }],
                take: limit,
            });
            return reservations.map(({ id }) => id);
        },

        listForCheckInReminder({ from, to }, client = getClient()) {
            return client.reservation.findMany({
                where: {
                    status: { in: [...REMINDABLE_RESERVATION_STATUSES] },
                    checkIn: { gte: from, lte: to },
                    rooms: { some: { status: REMINDABLE_ROOM_STATUS } },
                },
                select: RESERVATION_CHECKIN_REMINDER_FIELDS,
                orderBy: [{ checkIn: "asc" }, { id: "asc" }],
            });
        },

        findForExpiration(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_EXPIRATION_FIELDS,
            });
        },

        async cancelPendingRooms(
            { reservationId, cancelledAt, reason },
            client = getClient(),
        ) {
            const { count } = await client.reservationRoom.updateMany({
                where: {
                    reservationId,
                    status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
                },
                data: {
                    status: RESERVATION_ROOM_STATUSES.CANCELLED,
                    cancelledAt,
                    cancellationReason: reason,
                },
            });
            return count;
        },

        findForPayment(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_PAYMENT_FIELDS,
            });
        },

        findForCancellation(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_CANCELLATION_FIELDS,
            });
        },

        async cancelRoomIfActive(
            { reservationRoomId, cancelledAt, reason, cancelledByUserId },
            client = getClient(),
        ) {
            const { count } = await client.reservationRoom.updateMany({
                where: {
                    id: reservationRoomId,
                    status: { in: CANCELLABLE_ROOM_STATUSES },
                },
                data: {
                    status: RESERVATION_ROOM_STATUSES.CANCELLED,
                    cancelledAt,
                    cancellationReason: reason,
                    cancelledByUserId,
                },
            });
            return count > 0;
        },

        findForChange(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_CHANGE_FIELDS,
            });
        },

        findAuditSnapshot(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_AUDIT_FIELDS,
            });
        },

        async cancelRoomsForChange(
            { reservationRoomIds, cancelledAt, reason, cancelledByUserId },
            client = getClient(),
        ) {
            const { count } = await client.reservationRoom.updateMany({
                where: {
                    id: { in: reservationRoomIds },
                    status: { in: CANCELLABLE_ROOM_STATUSES },
                },
                data: {
                    status: RESERVATION_ROOM_STATUSES.CANCELLED,
                    cancelledAt,
                    cancellationReason: reason,
                    cancelledByUserId,
                },
            });
            return count;
        },

        applyStayChange(id, data, client = getClient()) {
            return client.reservation.update({
                where: { id },
                data,
                select: { id: true, status: true },
            });
        },

        async replaceGuests(
            { reservationRoomIds, guests, replacedAt },
            client = getClient(),
        ) {
            await client.guest.updateMany({
                where: {
                    reservationRoomId: { in: reservationRoomIds },
                    replacedAt: null,
                },
                data: { replacedAt },
            });
            const { count } = await client.guest.createMany({ data: guests });
            return count;
        },

        findForStatusChange(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_STATUS_CHANGE_FIELDS,
            });
        },

        async updateStatusIfCurrent(
            id,
            currentStatus,
            nextStatus,
            client = getClient(),
        ) {
            const { count } = await client.reservation.updateMany({
                where: { id, status: currentStatus },
                data: { status: nextStatus },
            });
            return count > 0;
        },

        findForSettlement(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: RESERVATION_SETTLEMENT_FIELDS,
            });
        },

        async updateRoomsStatus(
            reservationId,
            currentStatus,
            nextStatus,
            client = getClient(),
        ) {
            const { count } = await client.reservationRoom.updateMany({
                where: { reservationId, status: currentStatus },
                data: { status: nextStatus },
            });
            return count;
        },

        updateStatus(id, status, client = getClient()) {
            return client.reservation.update({
                where: { id },
                data: { status },
                select: { id: true, status: true },
            });
        },

        listByUser(userId, filters, { skip, take }, client = getClient()) {
            return client.reservation.findMany({
                where: buildCustomerWhere(userId, filters),
                select: RESERVATION_SUMMARY_FIELDS,
                orderBy:
                    CUSTOMER_TAB_ORDERS[filters.tab] ?? CUSTOMER_LIST_ORDER,
                skip,
                take,
            });
        },

        countByUser(userId, filters, client = getClient()) {
            return client.reservation.count({
                where: buildCustomerWhere(userId, filters),
            });
        },

        listByHotel(hotelId, filters, { skip, take }, client = getClient()) {
            return client.reservation.findMany({
                where: buildHotelWhere(hotelId, filters),
                select: RESERVATION_SUMMARY_FIELDS,
                orderBy: HOTEL_LIST_ORDER,
                skip,
                take,
            });
        },

        countByHotel(hotelId, filters, client = getClient()) {
            return client.reservation.count({
                where: buildHotelWhere(hotelId, filters),
            });
        },

        listForAdmin(filters, { skip, take }, client = getClient()) {
            return client.reservation.findMany({
                where: buildAdminWhere(filters),
                select: ADMIN_RESERVATION_SUMMARY_FIELDS,
                orderBy: CUSTOMER_LIST_ORDER,
                skip,
                take,
            });
        },

        countForAdmin(filters, client = getClient()) {
            return client.reservation.count({
                where: buildAdminWhere(filters),
            });
        },

        findCustomer(id, client = getClient()) {
            return client.reservation.findUnique({
                where: { id },
                select: {
                    user: { select: { id: true, name: true, email: true } },
                },
            });
        },

        create(data, client = getClient()) {
            return client.reservation.create({
                data,
                select: RESERVATION_FIELDS,
            });
        },
    });
}

export const reservationRepository = createReservationRepository();
