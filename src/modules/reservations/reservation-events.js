import { z } from "zod";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { USER_ROLES } from "../../constants/user-roles.js";
import { dateToCalendarDate } from "../../utils/calendar-date.js";
import { jobPublisher as defaultJobPublisher } from "../jobs/job-publisher.js";
import { JOB_TYPES } from "../jobs/job-queues.js";
import { RESERVATION_CHANGE_TYPES } from "./change-rules.js";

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
    reason = null,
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
        reason,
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

const reservationStatusSchema = z.enum(Object.values(RESERVATION_STATUSES));

const occurredAtSchema = z.iso.datetime();

export const reservationEventPayloadSchema = z.union([
    z
        .object({
            type: z.literal(RESERVATION_EVENT_TYPES.CREATED),
            reservationId: z.uuid(),
            userId: z.uuid(),
            code: z.string().trim().min(1),
            occurredAt: occurredAtSchema,
        })
        .strict(),
    z
        .object({
            type: z.literal(RESERVATION_EVENT_TYPES.ROOM_CANCELLED),
            reservationId: z.uuid(),
            reservationRoomId: z.uuid(),
            userId: z.uuid(),
            cancelledByUserId: z.uuid(),
            cancelledByRole: z.enum(Object.values(USER_ROLES)),
            reservationStatus: reservationStatusSchema,
            reason: z.string().trim().min(1).nullable(),
            occurredAt: occurredAtSchema,
        })
        .strict(),
    z
        .object({
            type: z.literal(RESERVATION_EVENT_TYPES.CHANGED),
            reservationId: z.uuid(),
            userId: z.uuid(),
            changeType: z.enum(Object.values(RESERVATION_CHANGE_TYPES)),
            reservationStatus: reservationStatusSchema,
            occurredAt: occurredAtSchema,
        })
        .strict(),
    z
        .object({
            type: z.literal(RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED),
            unitId: z.uuid(),
            reservationId: z.uuid(),
            nights: z.array(z.iso.date()).min(1),
            occurredAt: occurredAtSchema,
        })
        .strict(),
]);

export const NOTIFIED_RESERVATION_EVENT_TYPES = Object.freeze([
    RESERVATION_EVENT_TYPES.CREATED,
    RESERVATION_EVENT_TYPES.ROOM_CANCELLED,
    RESERVATION_EVENT_TYPES.CHANGED,
    RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED,
]);

function toReservationEventPayload(event) {
    return reservationEventPayloadSchema.parse({
        ...event,
        ...(event.nights && { nights: event.nights.map(dateToCalendarDate) }),
        occurredAt: event.occurredAt.toISOString(),
    });
}

export function createReservationEventPublisher({
    jobPublisher = defaultJobPublisher,
} = {}) {
    return Object.freeze({
        async publish(event) {
            if (!NOTIFIED_RESERVATION_EVENT_TYPES.includes(event.type)) {
                return;
            }
            await jobPublisher.publish(
                JOB_TYPES.NOTIFICATIONS_DISPATCH,
                toReservationEventPayload(event),
            );
        },
    });
}

export const reservationEventPublisher = createReservationEventPublisher();
