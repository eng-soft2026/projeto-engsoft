import { getPrisma } from "../lib/prisma.js";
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
        },
    },
});

const RESERVATION_SUMMARY_FIELDS = Object.freeze({
    id: true,
    code: true,
    status: true,
    checkIn: true,
    checkOut: true,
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

const CUSTOMER_LIST_ORDER = Object.freeze([
    { createdAt: "desc" },
    { id: "desc" },
]);

const HOTEL_LIST_ORDER = Object.freeze([{ checkIn: "asc" }, { id: "asc" }]);

function buildCustomerWhere(userId, { status }) {
    return { userId, ...(status ? { status } : {}) };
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

        listByUser(userId, filters, { skip, take }, client = getClient()) {
            return client.reservation.findMany({
                where: buildCustomerWhere(userId, filters),
                select: RESERVATION_SUMMARY_FIELDS,
                orderBy: CUSTOMER_LIST_ORDER,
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

        create(data, client = getClient()) {
            return client.reservation.create({
                data,
                select: RESERVATION_FIELDS,
            });
        },
    });
}

export const reservationRepository = createReservationRepository();
