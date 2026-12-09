import { describe, expect, it, vi } from "vitest";
import {
    buildReviewRepliedEvent,
    createReviewEventPublisher,
    noopReviewEventPublisher,
} from "../../../src/modules/reviews/review-events.js";

const REVIEW_ID = "11111111-1111-4111-8111-111111111111";
const REPLY_ID = "22222222-2222-4222-8222-222222222222";
const HOTEL_ID = "33333333-3333-4333-8333-333333333333";
const CUSTOMER_ID = "44444444-4444-4444-8444-444444444444";
const MANAGER_ID = "55555555-5555-4555-8555-555555555555";
const OCCURRED_AT = new Date("2026-12-09T12:00:00.000Z");

function buildEvent(overrides = {}) {
    return buildReviewRepliedEvent({
        reviewId: REVIEW_ID,
        replyId: REPLY_ID,
        hotelId: HOTEL_ID,
        reviewAuthorUserId: CUSTOMER_ID,
        managerUserId: MANAGER_ID,
        occurredAt: OCCURRED_AT,
        ...overrides,
    });
}

describe("createReviewEventPublisher (doc 13)", () => {
    it("publishes REVIEW_REPLIED to the notifications.dispatch queue", async () => {
        const jobPublisher = { publish: vi.fn(async () => {}) };
        const publisher = createReviewEventPublisher({ jobPublisher });

        await publisher.publish(buildEvent());

        expect(jobPublisher.publish).toHaveBeenCalledWith(
            "notifications.dispatch",
            {
                type: "REVIEW_REPLIED",
                reviewId: REVIEW_ID,
                replyId: REPLY_ID,
                hotelId: HOTEL_ID,
                reviewAuthorUserId: CUSTOMER_ID,
                managerUserId: MANAGER_ID,
                occurredAt: OCCURRED_AT.toISOString(),
            },
        );
    });

    it("refuses an invalid event before publishing", async () => {
        const jobPublisher = { publish: vi.fn(async () => {}) };
        const publisher = createReviewEventPublisher({ jobPublisher });

        await expect(
            publisher.publish(buildEvent({ replyId: "reply-1" })),
        ).rejects.toThrow();
        expect(jobPublisher.publish).not.toHaveBeenCalled();
    });
});

describe("review event defaults", () => {
    it("stamps occurredAt with the current time when omitted", () => {
        const event = buildEvent({ occurredAt: undefined });

        expect(event.occurredAt).toBeInstanceOf(Date);
    });

    it("lets the noop publisher accept any event without effects", async () => {
        await expect(
            noopReviewEventPublisher.publish({ type: "ANY" }),
        ).resolves.toBeUndefined();
    });
});
