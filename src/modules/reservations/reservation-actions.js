import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../constants/reservation-statuses.js";

const MS_PER_HOUR = 60 * 60 * 1000;
const CUSTOMER_DEADLINE_IN_HOURS = 24;
const CUSTOMER_DEADLINE_IN_MS = CUSTOMER_DEADLINE_IN_HOURS * MS_PER_HOUR;

const ACTIVE_ROOM_STATUSES = Object.freeze([
    RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
    RESERVATION_ROOM_STATUSES.CONFIRMED,
]);

const CANCELLABLE_RESERVATION_STATUSES = Object.freeze([
    RESERVATION_STATUSES.PENDING_PAYMENT,
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

const CHANGEABLE_RESERVATION_STATUSES = Object.freeze([
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

export function resolveCheckInAt(cancellationPolicy) {
    if (!cancellationPolicy) {
        return null;
    }
    const deadline = new Date(cancellationPolicy.refundDeadline);
    return new Date(deadline.getTime() + CUSTOMER_DEADLINE_IN_MS);
}

export function isWithinCustomerDeadline(checkInAt, now) {
    return checkInAt.getTime() - now.getTime() >= CUSTOMER_DEADLINE_IN_MS;
}

export function isRoomActive(room) {
    return ACTIVE_ROOM_STATUSES.includes(room.status);
}

export function listActiveRooms(reservation) {
    return reservation.rooms.filter(isRoomActive);
}

export function getRefundPreview({ checkInAt, now, room }) {
    const isPaid = room.status === RESERVATION_ROOM_STATUSES.CONFIRMED;
    const isRefundable = isPaid && isWithinCustomerDeadline(checkInAt, now);
    return {
        isPaid,
        isRefundable,
        refundAmount: isRefundable ? room.totalPrice : null,
    };
}

export function canCancelRoom(reservation, room) {
    return (
        CANCELLABLE_RESERVATION_STATUSES.includes(reservation.status) &&
        isRoomActive(room)
    );
}

export function canChangeReservation(reservation, now) {
    const checkInAt = resolveCheckInAt(reservation.cancellationPolicy);
    if (!checkInAt) {
        return false;
    }
    return (
        CHANGEABLE_RESERVATION_STATUSES.includes(reservation.status) &&
        listActiveRooms(reservation).length > 0 &&
        isWithinCustomerDeadline(checkInAt, now)
    );
}

export function listStayChangeRefunds(reservation) {
    return listActiveRooms(reservation)
        .filter((room) => room.status === RESERVATION_ROOM_STATUSES.CONFIRMED)
        .map((room) => ({
            reservationRoomId: room.id,
            roomNumber: room.roomNumber,
            amount: room.totalPrice,
        }));
}

export function toChangeRooms(reservation) {
    return listActiveRooms(reservation).map((room) => ({
        id: room.roomId,
        number: room.roomNumber,
        roomTypeName: room.roomTypeName,
        guests: room.guests.map((guest) => ({
            fullName: guest.fullName,
            birthDate: guest.birthDate,
        })),
    }));
}
