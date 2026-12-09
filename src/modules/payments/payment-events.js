export const PAYMENT_EVENT_TYPES = Object.freeze({
    CONFIRMED: "PAYMENT_CONFIRMED",
    FAILED: "PAYMENT_FAILED",
});

function buildPaymentEvent(
    type,
    { paymentId, reservationId, userId, code, occurredAt = new Date() },
) {
    return Object.freeze({
        type,
        paymentId,
        reservationId,
        userId,
        code,
        occurredAt,
    });
}

export function buildPaymentConfirmedEvent(data) {
    return buildPaymentEvent(PAYMENT_EVENT_TYPES.CONFIRMED, data);
}

export function buildPaymentFailedEvent(data) {
    return buildPaymentEvent(PAYMENT_EVENT_TYPES.FAILED, data);
}

export const noopPaymentEventPublisher = Object.freeze({
    async publish() {},
});
