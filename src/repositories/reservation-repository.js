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

        create(data, client = getClient()) {
            return client.reservation.create({
                data,
                select: RESERVATION_FIELDS,
            });
        },
    });
}

export const reservationRepository = createReservationRepository();
