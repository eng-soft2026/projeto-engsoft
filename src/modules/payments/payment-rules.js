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
import {
    compareAmounts,
    floorToCents,
    toDecimalString,
} from "../../utils/money.js";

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

function isChargedBy(payment, room) {
    return (
        room.createdAt <= payment.createdAt &&
        (!room.cancelledAt || room.cancelledAt > payment.createdAt) &&
        compareAmounts(room.totalPrice, 0) > 0
    );
}

export function listFullRefunds(payment, rooms) {
    const refunds = [];
    let remaining = floorToCents(payment.amount);
    for (const room of rooms.filter((item) => isChargedBy(payment, item))) {
        const amount = Decimal.min(floorToCents(room.totalPrice), remaining);
        if (amount.lte(0)) {
            break;
        }
        refunds.push({
            paymentId: payment.id,
            reservationRoomId: room.id,
            amount: toDecimalString(amount),
        });
        remaining = remaining.minus(amount);
    }
    return refunds;
}

export function getRefundableBalance(payment) {
    const refunded = payment.refunds.reduce(
        (total, refund) => total.plus(refund.amount),
        new Decimal(0),
    );
    return floorToCents(payment.amount).minus(refunded);
}

export function assertRefundWithinBalance(amount, balance) {
    if (compareAmounts(amount, balance) > 0) {
        throw new ConflictError(
            ERROR_CODES.REFUND_FAILED,
            "O valor do reembolso excede o valor pago.",
        );
    }
}

function hasRoomRefund(payment, reservationRoomId) {
    return payment.refunds.some(
        (refund) => refund.reservationRoomId === reservationRoomId,
    );
}

function findPaymentOfRoom(paidPayments, { reservationRoomId, createdAt }) {
    return paidPayments.find(
        (candidate) =>
            candidate.createdAt >= createdAt &&
            !hasRoomRefund(candidate, reservationRoomId),
    );
}

export function assignRoomRefunds(paidPayments, rooms) {
    const balances = new Map(
        paidPayments.map((payment) => [
            payment.id,
            getRefundableBalance(payment),
        ]),
    );
    return rooms.flatMap((room) => {
        const amount = floorToCents(room.amount);
        const payment = amount.gt(0) && findPaymentOfRoom(paidPayments, room);
        if (!payment) {
            return [];
        }
        const balance = balances.get(payment.id);
        assertRefundWithinBalance(amount, balance);
        balances.set(payment.id, balance.minus(amount));
        return [
            {
                paymentId: payment.id,
                reservationRoomId: room.reservationRoomId,
                amount: toDecimalString(amount),
            },
        ];
    });
}
