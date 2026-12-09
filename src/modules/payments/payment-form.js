import { MIN_INSTALLMENTS, PAYMENT_METHODS } from "../../constants/payment.js";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { buildConfirmationHref } from "./payment-confirmation.js";

export const PAYMENT_PHASES = Object.freeze({
    CHOOSING: "CHOOSING",
    PAYING: "PAYING",
    CONFIRMING: "CONFIRMING",
    CONFIRMED: "CONFIRMED",
});

export const PAYMENT_METHOD_OPTIONS = Object.freeze([
    { value: PAYMENT_METHODS.CREDIT_CARD, label: "Cartão de crédito" },
    { value: PAYMENT_METHODS.DEBIT_CARD, label: "Cartão de débito" },
    { value: PAYMENT_METHODS.PIX, label: "PIX" },
]);

export const CONFIRMATION_POLL_INTERVAL_MS = 2000;

export const STRIPE_UNAVAILABLE_MESSAGE =
    "O pagamento está indisponível no momento. Tente novamente em instantes.";
export const PAYMENT_DECLINED_MESSAGE =
    "O pagamento não foi aprovado. Confira os dados ou escolha outra forma de pagamento.";
export const PAYMENT_NOT_CONFIRMED_MESSAGE =
    "O pagamento não confirmou a reserva. Veja a situação em Minhas reservas.";
export const PAYMENT_CONFIRMING_MESSAGE =
    "Aguardando a confirmação do pagamento";
export const PAYMENT_CONFIRMED_MESSAGE =
    "Pagamento confirmado. Reserva garantida!";

export function canChooseInstallments(method, maxInstallments) {
    return (
        method === PAYMENT_METHODS.CREDIT_CARD &&
        maxInstallments > MIN_INSTALLMENTS
    );
}

export function listInstallmentOptions(maxInstallments) {
    const count = Math.max(MIN_INSTALLMENTS, maxInstallments ?? 0);
    return Array.from({ length: count }, (_, index) => {
        const installments = index + MIN_INSTALLMENTS;
        return {
            value: String(installments),
            label:
                installments === MIN_INSTALLMENTS
                    ? "À vista"
                    : `${installments}x sem juros`,
        };
    });
}

export function resolveInstallments(method, installments, maxInstallments) {
    if (!canChooseInstallments(method, maxInstallments)) {
        return MIN_INSTALLMENTS;
    }
    return Math.min(Math.max(installments, MIN_INSTALLMENTS), maxInstallments);
}

export function isPaymentSettled(reservation) {
    return reservation.status === RESERVATION_STATUSES.CONFIRMED;
}

export function isPaymentPending(reservation) {
    return reservation.status === RESERVATION_STATUSES.PENDING_PAYMENT;
}

export function buildPaymentReturnUrl(reservationId, origin) {
    return new URL(buildConfirmationHref(reservationId), origin).toString();
}
