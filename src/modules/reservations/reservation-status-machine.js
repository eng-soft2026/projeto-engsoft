import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../constants/reservation-statuses.js";
import { ConflictError, ERROR_CODES } from "../../lib/errors.js";

function freezeTargets(...statuses) {
    return Object.freeze(statuses);
}

const RESERVATION_TRANSITIONS = Object.freeze({
    [RESERVATION_STATUSES.PENDING_PAYMENT]: freezeTargets(
        RESERVATION_STATUSES.CONFIRMED,
        RESERVATION_STATUSES.PARTIALLY_CANCELLED,
        RESERVATION_STATUSES.CANCELLED,
    ),
    [RESERVATION_STATUSES.CONFIRMED]: freezeTargets(
        RESERVATION_STATUSES.PENDING_PAYMENT,
        RESERVATION_STATUSES.PARTIALLY_CANCELLED,
        RESERVATION_STATUSES.CANCELLED,
        RESERVATION_STATUSES.COMPLETED,
        RESERVATION_STATUSES.NO_SHOW,
    ),
    [RESERVATION_STATUSES.PARTIALLY_CANCELLED]: freezeTargets(
        RESERVATION_STATUSES.PENDING_PAYMENT,
        RESERVATION_STATUSES.CANCELLED,
        RESERVATION_STATUSES.COMPLETED,
        RESERVATION_STATUSES.NO_SHOW,
    ),
    [RESERVATION_STATUSES.CANCELLED]: freezeTargets(),
    [RESERVATION_STATUSES.COMPLETED]: freezeTargets(),
    [RESERVATION_STATUSES.NO_SHOW]: freezeTargets(),
});

const RESERVATION_ROOM_TRANSITIONS = Object.freeze({
    [RESERVATION_ROOM_STATUSES.PENDING_PAYMENT]: freezeTargets(
        RESERVATION_ROOM_STATUSES.CONFIRMED,
        RESERVATION_ROOM_STATUSES.CANCELLED,
    ),
    [RESERVATION_ROOM_STATUSES.CONFIRMED]: freezeTargets(
        RESERVATION_ROOM_STATUSES.CANCELLED,
        RESERVATION_ROOM_STATUSES.COMPLETED,
        RESERVATION_ROOM_STATUSES.NO_SHOW,
    ),
    [RESERVATION_ROOM_STATUSES.CANCELLED]: freezeTargets(),
    [RESERVATION_ROOM_STATUSES.COMPLETED]: freezeTargets(),
    [RESERVATION_ROOM_STATUSES.NO_SHOW]: freezeTargets(),
});

export function createInvalidReservationStatusError(
    message = "A ação não é permitida para o status atual da reserva.",
) {
    return new ConflictError(ERROR_CODES.INVALID_RESERVATION_STATUS, message);
}

export function canTransitionReservation(currentStatus, nextStatus) {
    return Boolean(
        RESERVATION_TRANSITIONS[currentStatus]?.includes(nextStatus),
    );
}

export function canTransitionReservationRoom(currentStatus, nextStatus) {
    return Boolean(
        RESERVATION_ROOM_TRANSITIONS[currentStatus]?.includes(nextStatus),
    );
}

export function assertReservationTransition(currentStatus, nextStatus) {
    if (!canTransitionReservation(currentStatus, nextStatus)) {
        throw createInvalidReservationStatusError();
    }
}

export function assertReservationRoomTransition(currentStatus, nextStatus) {
    if (!canTransitionReservationRoom(currentStatus, nextStatus)) {
        throw createInvalidReservationStatusError();
    }
}

export function isFinalReservationStatus(status) {
    return RESERVATION_TRANSITIONS[status]?.length === 0;
}
