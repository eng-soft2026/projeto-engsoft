export const RESERVATION_EVENT_TYPES = Object.freeze({
    CREATED: "RESERVATION_CREATED",
});

export function buildReservationCreatedEvent({
    reservationId,
    userId,
    code,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: RESERVATION_EVENT_TYPES.CREATED,
        reservationId,
        userId,
        code,
        occurredAt,
    });
}

export const noopReservationEventPublisher = Object.freeze({
    async publish() {},
});
