import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../constants/reservation-statuses.js";
import { isHoldActive } from "./reservation-tabs.js";

export const EXPIRATION_CANCELLATION_REASON = "Prazo de pagamento expirado.";

export const EXPIRABLE_STATUSES = Object.freeze([
    RESERVATION_STATUSES.PENDING_PAYMENT,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

const UNPAID_ROOM_STATUSES = [
    RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
    RESERVATION_ROOM_STATUSES.CANCELLED,
];

export function isPaymentOverdue(reservation, now) {
    const { status, holdExpiresAt, rooms } = reservation;
    if (!EXPIRABLE_STATUSES.includes(status) || !holdExpiresAt) {
        return false;
    }
    const isUnpaid =
        rooms.some(
            (room) => room.status === RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
        ) && rooms.every((room) => UNPAID_ROOM_STATUSES.includes(room.status));
    return isUnpaid && !isHoldActive({ holdExpiresAt }, now);
}
