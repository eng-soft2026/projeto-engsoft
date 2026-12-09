import { z } from "zod";
import { HOTEL_STATUSES } from "../../constants/hotel-statuses.js";
import { jobPublisher as defaultJobPublisher } from "../jobs/job-publisher.js";
import { JOB_TYPES } from "../jobs/job-queues.js";
import { HOTEL_ACTIONS } from "./hotel-status-machine.js";

export const HOTEL_EVENT_TYPES = Object.freeze({
    SUBMITTED: "HOTEL_SUBMITTED",
    APPROVED: "HOTEL_APPROVED",
    CHANGES_REQUESTED: "HOTEL_CHANGES_REQUESTED",
    BLOCKED: "HOTEL_BLOCKED",
    UNBLOCKED: "HOTEL_UNBLOCKED",
});

const hotelStatusSchema = z.enum(Object.values(HOTEL_STATUSES));

export const hotelEventPayloadSchema = z
    .object({
        type: z.enum(Object.values(HOTEL_EVENT_TYPES)),
        hotelId: z.uuid(),
        actorUserId: z.uuid(),
        fromStatus: hotelStatusSchema,
        toStatus: hotelStatusSchema,
        reason: z.string().trim().min(1).nullable(),
        occurredAt: z.iso.datetime(),
    })
    .strict();

const EVENT_TYPE_BY_ACTION = Object.freeze({
    [HOTEL_ACTIONS.SUBMIT_REVIEW]: HOTEL_EVENT_TYPES.SUBMITTED,
    [HOTEL_ACTIONS.APPROVE]: HOTEL_EVENT_TYPES.APPROVED,
    [HOTEL_ACTIONS.REQUEST_CHANGES]: HOTEL_EVENT_TYPES.CHANGES_REQUESTED,
    [HOTEL_ACTIONS.BLOCK]: HOTEL_EVENT_TYPES.BLOCKED,
    [HOTEL_ACTIONS.UNBLOCK]: HOTEL_EVENT_TYPES.UNBLOCKED,
});

export function buildHotelEvent({
    action,
    hotelId,
    actorUserId,
    fromStatus,
    toStatus,
    reason = null,
}) {
    return Object.freeze({
        type: EVENT_TYPE_BY_ACTION[action],
        hotelId,
        actorUserId,
        fromStatus,
        toStatus,
        reason,
        occurredAt: new Date(),
    });
}

export const noopHotelEventPublisher = Object.freeze({
    async publish() {},
});

export function createHotelEventPublisher({
    jobPublisher = defaultJobPublisher,
} = {}) {
    return Object.freeze({
        async publish(event) {
            const payload = hotelEventPayloadSchema.parse({
                ...event,
                occurredAt: event.occurredAt.toISOString(),
            });
            await jobPublisher.publish(
                JOB_TYPES.NOTIFICATIONS_DISPATCH,
                payload,
            );
        },
    });
}

export const hotelEventPublisher = createHotelEventPublisher();
