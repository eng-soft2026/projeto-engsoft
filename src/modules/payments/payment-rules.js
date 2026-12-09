import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import {
    INSTALLMENTS_MIN_GROSS_AMOUNT,
    MAX_INSTALLMENTS,
    MIN_INSTALLMENTS,
    MIN_PIX_EXPIRATION_MS,
    PAYMENT_METHODS,
} from "../../constants/payment.js";
import {
    PLATFORM_COMMISSION_RATE,
    SERVICE_FEE_RATE,
} from "../../constants/pricing.js";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import {
    ConflictError,
    ERROR_CODES,
    ValidationError,
} from "../../lib/errors.js";
import { compareAmounts, floorToCents } from "../../utils/money.js";

export function calculatePlatformFees(grossAmount) {
    const gross = new Decimal(grossAmount);
    return {
        serviceFee: floorToCents(gross.times(SERVICE_FEE_RATE)),
        platformCommission: floorToCents(gross.times(PLATFORM_COMMISSION_RATE)),
    };
}

export function getMaxInstallments({ method, grossAmount }) {
    if (method !== PAYMENT_METHODS.CREDIT_CARD) {
        return MIN_INSTALLMENTS;
    }
    if (compareAmounts(grossAmount, INSTALLMENTS_MIN_GROSS_AMOUNT) <= 0) {
        return MIN_INSTALLMENTS;
    }
    return MAX_INSTALLMENTS;
}

export function assertInstallmentsAllowed({
    method,
    installments,
    grossAmount,
}) {
    if (installments <= getMaxInstallments({ method, grossAmount })) {
        return;
    }
    if (method !== PAYMENT_METHODS.CREDIT_CARD) {
        throw new ValidationError(
            "O parcelamento só está disponível no cartão de crédito.",
        );
    }
    throw new ValidationError(
        "O parcelamento só está disponível para hospedagens acima de R$ 1.500,00.",
    );
}

export function resolvePaymentExpiresAt({ method, holdExpiresAt, now }) {
    if (method !== PAYMENT_METHODS.PIX) {
        return null;
    }
    if (holdExpiresAt.getTime() - now.getTime() < MIN_PIX_EXPIRATION_MS) {
        throw new ConflictError(
            ERROR_CODES.PAYMENT_FAILED,
            "Não há tempo suficiente para pagar com PIX antes de a reserva expirar. Escolha outra forma.",
        );
    }
    return holdExpiresAt;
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

function hasRoomRefund(payment, reservationRoomId) {
    return payment.refunds.some(
        (refund) => refund.reservationRoomId === reservationRoomId,
    );
}

export function assignRoomRefunds(paidPayments, rooms) {
    return rooms
        .filter(({ amount }) => compareAmounts(amount, 0) > 0)
        .flatMap(({ reservationRoomId, createdAt, amount }) => {
            const payment = paidPayments.find(
                (candidate) =>
                    candidate.createdAt >= createdAt &&
                    !hasRoomRefund(candidate, reservationRoomId),
            );
            return payment
                ? [{ paymentId: payment.id, reservationRoomId, amount }]
                : [];
        });
}
