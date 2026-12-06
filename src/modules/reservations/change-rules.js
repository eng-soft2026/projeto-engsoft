import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { ConflictError, ERROR_CODES } from "../../lib/errors.js";

const MS_PER_HOUR = 60 * 60 * 1000;
const CHANGE_DEADLINE_IN_HOURS = 24;

export const RESERVATION_CHANGE_TYPES = Object.freeze({
    STAY: "STAY",
    GUESTS: "GUESTS",
});

export const CHANGEABLE_RESERVATION_STATUSES = Object.freeze([
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

export const CHANGE_CANCELLATION_REASON = "Alteração da reserva.";

function createCannotBeChangedError(message) {
    return new ConflictError(
        ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        message,
    );
}

export function resolveChangeType({ roomIds }) {
    return roomIds === undefined
        ? RESERVATION_CHANGE_TYPES.GUESTS
        : RESERVATION_CHANGE_TYPES.STAY;
}

export function assertReservationChangeable({
    status,
    activeRoomCount,
    checkIn,
    now,
}) {
    if (
        !CHANGEABLE_RESERVATION_STATUSES.includes(status) ||
        activeRoomCount === 0
    ) {
        throw createCannotBeChangedError(
            "Só reservas confirmadas podem ser alteradas.",
        );
    }

    if ((checkIn - now) / MS_PER_HOUR < CHANGE_DEADLINE_IN_HOURS) {
        throw createCannotBeChangedError(
            "A reserva só pode ser alterada até 24 horas antes do check-in.",
        );
    }
}
