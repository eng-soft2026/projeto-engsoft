import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { isHoldExpired } from "../reservations/reservation-tabs.js";
import { buildReservationHref } from "../reservations/reservation-labels.js";

export const CONFIRMATION_STATES = Object.freeze({
    CONFIRMED: "CONFIRMED",
    PENDING: "PENDING",
    DECLINED: "DECLINED",
});

export const STRIPE_REDIRECT_STATUSES = Object.freeze({
    SUCCEEDED: "succeeded",
    PROCESSING: "processing",
    FAILED: "failed",
});

export const MAX_CONFIRMATION_POLLS = 30;

export const CONFIRMATION_TITLES = Object.freeze({
    [CONFIRMATION_STATES.CONFIRMED]: "Reserva confirmada",
    [CONFIRMATION_STATES.PENDING]: "Aguardando a confirmação do pagamento",
    [CONFIRMATION_STATES.DECLINED]: "Reserva não confirmada",
});

export const CONFIRMED_DESCRIPTION =
    "O pagamento foi confirmado e os quartos estão garantidos.";
export const PENDING_DESCRIPTION =
    "Assim que o pagamento for confirmado, esta página é atualizada.";
export const PENDING_TIMEOUT_DESCRIPTION =
    "A confirmação está demorando mais que o esperado. Veja a situação da reserva mais tarde em Minhas reservas.";
export const DECLINED_PAYMENT_DESCRIPTION =
    "O pagamento não foi aprovado. A reserva não foi confirmada.";
export const EXPIRED_DESCRIPTION =
    "O prazo para pagamento terminou e os quartos foram liberados.";
export const CANCELLED_DESCRIPTION = "A reserva foi cancelada.";

const CONFIRMED_STATUSES = Object.freeze([
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
    RESERVATION_STATUSES.COMPLETED,
    RESERVATION_STATUSES.NO_SHOW,
]);

export function parseRedirectStatus(value) {
    return Object.values(STRIPE_REDIRECT_STATUSES).includes(value)
        ? value
        : null;
}

export function resolveConfirmationState(reservation, { now, redirectStatus }) {
    if (CONFIRMED_STATUSES.includes(reservation.status)) {
        return CONFIRMATION_STATES.CONFIRMED;
    }
    if (reservation.status !== RESERVATION_STATUSES.PENDING_PAYMENT) {
        return CONFIRMATION_STATES.DECLINED;
    }
    if (isHoldExpired(reservation, now)) {
        return CONFIRMATION_STATES.DECLINED;
    }
    if (redirectStatus === STRIPE_REDIRECT_STATUSES.FAILED) {
        return CONFIRMATION_STATES.DECLINED;
    }
    return CONFIRMATION_STATES.PENDING;
}

export function describeDeclinedReservation(reservation, now) {
    if (reservation.status === RESERVATION_STATUSES.CANCELLED) {
        return CANCELLED_DESCRIPTION;
    }
    if (isHoldExpired(reservation, now)) {
        return EXPIRED_DESCRIPTION;
    }
    return DECLINED_PAYMENT_DESCRIPTION;
}

export function buildConfirmationHref(reservationId) {
    return `${buildReservationHref(reservationId)}/confirmation`;
}
