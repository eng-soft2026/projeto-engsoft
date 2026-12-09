import { describe, expect, it, vi } from "vitest";
import {
    buildRefundUpdatedEvent,
    createRefundEventPublisher,
    noopRefundEventPublisher,
    refundEventPayloadSchema,
} from "../../../src/modules/payments/refund-events.js";
import { createDeterministicUuid } from "../../../src/utils/deterministic-uuid.js";

const REFUND = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    reservationId: "22222222-2222-4222-8222-222222222222",
    reservationRoomId: "33333333-3333-4333-8333-333333333333",
    userId: "44444444-4444-4444-8444-444444444444",
    amount: "1100.5",
});
const OCCURRED_AT = new Date("2026-12-09T12:00:00.000Z");

describe("refund events", () => {
    it("builds the event with the amount in two decimal places", () => {
        expect(
            buildRefundUpdatedEvent({
                refund: REFUND,
                status: "COMPLETED",
                occurredAt: OCCURRED_AT,
            }),
        ).toEqual({
            type: "REFUND_UPDATED",
            refundId: REFUND.id,
            reservationId: REFUND.reservationId,
            reservationRoomId: REFUND.reservationRoomId,
            userId: REFUND.userId,
            amount: "1100.50",
            status: "COMPLETED",
            occurredAt: OCCURRED_AT,
        });
    });

    it("publishes to notifications.dispatch with a job id per refund and status", async () => {
        const jobPublisher = { publish: vi.fn(async () => {}) };
        const publisher = createRefundEventPublisher({ jobPublisher });

        await publisher.publish(
            buildRefundUpdatedEvent({
                refund: REFUND,
                status: "FAILED",
                occurredAt: OCCURRED_AT,
            }),
        );

        expect(jobPublisher.publish).toHaveBeenCalledWith(
            "notifications.dispatch",
            expect.objectContaining({
                type: "REFUND_UPDATED",
                status: "FAILED",
                occurredAt: "2026-12-09T12:00:00.000Z",
            }),
            {
                jobId: createDeterministicUuid(
                    REFUND.id,
                    "FAILED",
                    "refund-notification",
                ),
            },
        );
    });

    it("does not notify a refund that is only requested", () => {
        expect(
            refundEventPayloadSchema.safeParse({
                type: "REFUND_UPDATED",
                refundId: REFUND.id,
                reservationId: REFUND.reservationId,
                reservationRoomId: REFUND.reservationRoomId,
                userId: REFUND.userId,
                amount: "1100.00",
                status: "REQUESTED",
                occurredAt: "2026-12-09T12:00:00.000Z",
            }).success,
        ).toBe(false);
    });
});

describe("refund event defaults", () => {
    it("stamps occurredAt with the current time when omitted", () => {
        const event = buildRefundUpdatedEvent({
            refund: REFUND,
            status: "COMPLETED",
        });

        expect(event.occurredAt).toBeInstanceOf(Date);
    });

    it("lets the noop publisher accept any event without effects", async () => {
        await expect(
            noopRefundEventPublisher.publish({ type: "ANY" }),
        ).resolves.toBeUndefined();
    });
});
