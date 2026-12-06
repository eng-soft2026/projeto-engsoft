import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";

export const RESERVATION_TABS = Object.freeze({
    UPCOMING: "upcoming",
    PAST: "past",
    CANCELLED: "cancelled",
});

export const DEFAULT_RESERVATION_TAB = RESERVATION_TABS.UPCOMING;

export const STAY_STATUSES = Object.freeze([
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

export const ENDED_STATUSES = Object.freeze([
    RESERVATION_STATUSES.COMPLETED,
    RESERVATION_STATUSES.NO_SHOW,
]);

export function isReservationTab(value) {
    return Object.values(RESERVATION_TABS).includes(value);
}

export function isHoldActive({ holdExpiresAt }, now) {
    if (!holdExpiresAt) {
        return false;
    }
    return new Date(holdExpiresAt).getTime() > now.getTime();
}

export function isHoldExpired(reservation, now) {
    return (
        reservation.status === RESERVATION_STATUSES.PENDING_PAYMENT &&
        !isHoldActive(reservation, now)
    );
}

export function resolveReservationTab(reservation, { today, now }) {
    if (reservation.status === RESERVATION_STATUSES.PENDING_PAYMENT) {
        return isHoldActive(reservation, now)
            ? RESERVATION_TABS.UPCOMING
            : RESERVATION_TABS.CANCELLED;
    }
    if (STAY_STATUSES.includes(reservation.status)) {
        return reservation.checkOut > today
            ? RESERVATION_TABS.UPCOMING
            : RESERVATION_TABS.PAST;
    }
    if (ENDED_STATUSES.includes(reservation.status)) {
        return RESERVATION_TABS.PAST;
    }
    return RESERVATION_TABS.CANCELLED;
}
