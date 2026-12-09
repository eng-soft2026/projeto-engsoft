import { z } from "zod";
import { REFUND_STATUSES } from "../../constants/payment.js";
import { createDeterministicUuid } from "../../utils/deterministic-uuid.js";
import { toDecimalString } from "../../utils/money.js";
import { jobPublisher as defaultJobPublisher } from "../jobs/job-publisher.js";
import { JOB_TYPES } from "../jobs/job-queues.js";

export const REFUND_EVENT_TYPES = Object.freeze({
    UPDATED: "REFUND_UPDATED",
});

export const NOTIFIED_REFUND_STATUSES = Object.freeze([
    REFUND_STATUSES.COMPLETED,
    REFUND_STATUSES.FAILED,
]);

export const refundEventPayloadSchema = z
    .object({
        type: z.literal(REFUND_EVENT_TYPES.UPDATED),
        refundId: z.uuid(),
        reservationId: z.uuid(),
        reservationRoomId: z.uuid(),
        userId: z.uuid(),
        amount: z.string().regex(/^\d+\.\d{2}$/),
        status: z.enum(NOTIFIED_REFUND_STATUSES),
        occurredAt: z.iso.datetime(),
    })
    .strict();

export function buildRefundUpdatedEvent({
    refund,
    status,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: REFUND_EVENT_TYPES.UPDATED,
        refundId: refund.id,
        reservationId: refund.reservationId,
        reservationRoomId: refund.reservationRoomId,
        userId: refund.userId,
        amount: toDecimalString(refund.amount),
        status,
        occurredAt,
    });
}

export function createRefundEventPublisher({
    jobPublisher = defaultJobPublisher,
} = {}) {
    return Object.freeze({
        async publish(event) {
            const payload = refundEventPayloadSchema.parse({
                ...event,
                occurredAt: event.occurredAt.toISOString(),
            });
            await jobPublisher.publish(
                JOB_TYPES.NOTIFICATIONS_DISPATCH,
                payload,
                {
                    jobId: createDeterministicUuid(
                        event.refundId,
                        event.status,
                        "refund-notification",
                    ),
                },
            );
        },
    });
}

export const noopRefundEventPublisher = Object.freeze({
    async publish() {},
});

export const refundEventPublisher = createRefundEventPublisher();
