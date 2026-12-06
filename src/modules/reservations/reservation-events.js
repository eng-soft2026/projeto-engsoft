export const RESERVATION_EVENT_TYPES = Object.freeze({
    CREATED: "RESERVATION_CREATED",
    ROOM_CANCELLED: "RESERVATION_ROOM_CANCELLED",
    CHANGED: "RESERVATION_CHANGED",
    REFUND_REQUESTED: "REFUND_REQUESTED",
    OVERBOOKING_LIMIT_REACHED: "OVERBOOKING_LIMIT_REACHED",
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

export function buildReservationRoomCancelledEvent({
    reservationId,
    reservationRoomId,
    userId,
    cancelledByUserId,
    cancelledByRole,
    reservationStatus,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: RESERVATION_EVENT_TYPES.ROOM_CANCELLED,
        reservationId,
        reservationRoomId,
        userId,
        cancelledByUserId,
        cancelledByRole,
        reservationStatus,
        occurredAt,
    });
}

export function buildReservationChangedEvent({
    reservationId,
    userId,
    changeType,
    reservationStatus,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: RESERVATION_EVENT_TYPES.CHANGED,
        reservationId,
        userId,
        changeType,
        reservationStatus,
        occurredAt,
    });
}

export function buildRefundRequestedEvent({
    reservationId,
    reservationRoomId,
    userId,
    amount,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
        reservationId,
        reservationRoomId,
        userId,
        amount,
        occurredAt,
    });
}

export function buildOverbookingLimitReachedEvent({
    unitId,
    reservationId,
    nights,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED,
        unitId,
        reservationId,
        nights: Object.freeze([...nights]),
        occurredAt,
    });
}

export const noopReservationEventPublisher = Object.freeze({
    async publish() {},
});
