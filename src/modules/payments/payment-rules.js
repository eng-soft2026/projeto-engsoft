import {
    INSTALLMENTS_MIN_GROSS_AMOUNT,
    MIN_INSTALLMENTS,
    PAYMENT_METHODS,
} from "../../constants/payment.js";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import {
    ConflictError,
    ERROR_CODES,
    ValidationError,
} from "../../lib/errors.js";
import { compareAmounts } from "../../utils/money.js";

export function assertInstallmentsAllowed({
    method,
    installments,
    grossAmount,
}) {
    if (installments === MIN_INSTALLMENTS) {
        return;
    }
    if (method !== PAYMENT_METHODS.CREDIT_CARD) {
        throw new ValidationError(
            "O parcelamento só está disponível no cartão de crédito.",
        );
    }
    if (compareAmounts(grossAmount, INSTALLMENTS_MIN_GROSS_AMOUNT) <= 0) {
        throw new ValidationError(
            "O parcelamento só está disponível para hospedagens acima de R$ 1.500,00.",
        );
    }
}

export function assertReservationPayable(reservation, now) {
    if (reservation.status !== RESERVATION_STATUSES.PENDING_PAYMENT) {
        throw new ConflictError(
            ERROR_CODES.INVALID_RESERVATION_STATUS,
            "Esta reserva não está aguardando pagamento.",
        );
    }
    if (!reservation.holdExpiresAt || reservation.holdExpiresAt <= now) {
        throw new ConflictError(
            ERROR_CODES.HOLD_EXPIRED,
            "O tempo para pagar a reserva expirou. Faça uma nova busca.",
        );
    }
}

export function isSamePaymentRequest(
    payment,
    { method, installments, amount },
) {
    return (
        payment.method === method &&
        payment.installments === installments &&
        compareAmounts(payment.amount, amount) === 0
    );
}

export function isReservationSettledBy(payment, reservation, now) {
    const { status, holdExpiresAt, totalAmount } = reservation;
    return (
        status === RESERVATION_STATUSES.PENDING_PAYMENT &&
        Boolean(holdExpiresAt) &&
        holdExpiresAt > now &&
        compareAmounts(payment.amount, totalAmount) === 0
    );
}

export function listFullRefunds(payment, rooms) {
    return rooms
        .filter(
            ({ createdAt, cancelledAt, totalPrice }) =>
                createdAt <= payment.createdAt &&
                (!cancelledAt || cancelledAt > payment.createdAt) &&
                compareAmounts(totalPrice, 0) > 0,
        )
        .map(({ id, totalPrice }) => ({
            paymentId: payment.id,
            reservationRoomId: id,
            amount: totalPrice,
        }));
}
