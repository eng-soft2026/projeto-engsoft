import { z } from "zod";
import { jobPublisher as defaultJobPublisher } from "../jobs/job-publisher.js";
import { JOB_TYPES } from "../jobs/job-queues.js";

export const REVIEW_EVENT_TYPES = Object.freeze({
    REPLIED: "REVIEW_REPLIED",
});

export function buildReviewRepliedEvent({
    reviewId,
    replyId,
    hotelId,
    reviewAuthorUserId,
    managerUserId,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: REVIEW_EVENT_TYPES.REPLIED,
        reviewId,
        replyId,
        hotelId,
        reviewAuthorUserId,
        managerUserId,
        occurredAt,
    });
}

export const noopReviewEventPublisher = Object.freeze({
    async publish() {},
});

export const reviewEventPayloadSchema = z
    .object({
        type: z.literal(REVIEW_EVENT_TYPES.REPLIED),
        reviewId: z.uuid(),
        replyId: z.uuid(),
        hotelId: z.uuid(),
        reviewAuthorUserId: z.uuid(),
        managerUserId: z.uuid(),
        occurredAt: z.iso.datetime(),
    })
    .strict();

export function createReviewEventPublisher({
    jobPublisher = defaultJobPublisher,
} = {}) {
    return Object.freeze({
        async publish(event) {
            const payload = reviewEventPayloadSchema.parse({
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

export const reviewEventPublisher = createReviewEventPublisher();
