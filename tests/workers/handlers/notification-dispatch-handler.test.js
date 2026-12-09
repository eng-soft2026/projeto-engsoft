import { describe, expect, it, vi } from "vitest";
import { createNotificationDispatchHandler } from "../../../src/workers/handlers/notification-dispatch-handler.js";
import { createJobHandlerRegistry } from "../../../src/workers/job-handler-registry.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const HOTEL_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "55555555-5555-4555-8555-555555555555";

const RESERVATION_ID = "33333333-3333-4333-8333-333333333333";
const CUSTOMER_ID = "44444444-4444-4444-8444-444444444444";
const UNIT_ID = "66666666-6666-4666-8666-666666666666";
const REVIEW_ID = "77777777-7777-4777-8777-777777777777";
const REPLY_ID = "88888888-8888-4888-8888-888888888888";
const MANAGER_ID = "99999999-9999-4999-8999-999999999999";
const OCCURRED_AT = "2026-12-09T12:00:00.000Z";

const EVENT = Object.freeze({
    type: "HOTEL_APPROVED",
    hotelId: HOTEL_ID,
    actorUserId: ADMIN_ID,
    fromStatus: "UNDER_REVIEW",
    toStatus: "PUBLISHED",
    reason: "Cadastro completo",
    occurredAt: "2026-12-09T12:00:00.000Z",
});

function buildHandler() {
    const notificationDispatchService = {
        dispatchEvent: vi.fn(async () => ({ recipientCount: 1 })),
    };
    return {
        notificationDispatchService,
        handler: createNotificationDispatchHandler({
            notificationDispatchService,
        }),
    };
}

describe("createNotificationDispatchHandler", () => {
    it("is a valid handler of the notifications.dispatch queue", () => {
        const { handler } = buildHandler();

        expect(createJobHandlerRegistry([handler]).types).toEqual([
            "notifications.dispatch",
        ]);
    });

    it("dispatches the event with the job id", async () => {
        const { handler, notificationDispatchService } = buildHandler();

        await handler.handle(EVENT, {
            jobId: JOB_ID,
            attempt: 1,
            correlationId: "req-1",
        });

        expect(notificationDispatchService.dispatchEvent).toHaveBeenCalledWith(
            EVENT,
            { jobId: JOB_ID },
        );
    });

    it.each([
        ["an unknown event type", { type: "HOTEL_ARCHIVED" }],
        ["an invalid hotel id", { hotelId: "hotel-1" }],
        ["an extra field", { extra: true }],
    ])("refuses %s in the payload", (_, change) => {
        const { handler } = buildHandler();

        expect(
            handler.payloadSchema.safeParse({ ...EVENT, ...change }).success,
        ).toBe(false);
    });

    it.each([
        [
            "RESERVATION_CREATED",
            {
                type: "RESERVATION_CREATED",
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                code: "RSV-ABC123",
                occurredAt: OCCURRED_AT,
            },
        ],
        [
            "RESERVATION_ROOM_CANCELLED",
            {
                type: "RESERVATION_ROOM_CANCELLED",
                reservationId: RESERVATION_ID,
                reservationRoomId: REPLY_ID,
                userId: CUSTOMER_ID,
                cancelledByUserId: MANAGER_ID,
                cancelledByRole: "MANAGER",
                reservationStatus: "CANCELLED",
                reason: null,
                occurredAt: OCCURRED_AT,
            },
        ],
        [
            "RESERVATION_CHANGED",
            {
                type: "RESERVATION_CHANGED",
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                changeType: "GUESTS",
                reservationStatus: "CONFIRMED",
                occurredAt: OCCURRED_AT,
            },
        ],
        [
            "OVERBOOKING_LIMIT_REACHED",
            {
                type: "OVERBOOKING_LIMIT_REACHED",
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: ["2026-12-20"],
                occurredAt: OCCURRED_AT,
            },
        ],
        [
            "REVIEW_REPLIED",
            {
                type: "REVIEW_REPLIED",
                reviewId: REVIEW_ID,
                replyId: REPLY_ID,
                hotelId: HOTEL_ID,
                reviewAuthorUserId: CUSTOMER_ID,
                managerUserId: MANAGER_ID,
                occurredAt: OCCURRED_AT,
            },
        ],
        [
            "REFUND_UPDATED",
            {
                type: "REFUND_UPDATED",
                refundId: REVIEW_ID,
                reservationId: RESERVATION_ID,
                reservationRoomId: REPLY_ID,
                userId: CUSTOMER_ID,
                amount: "440.00",
                status: "COMPLETED",
                occurredAt: OCCURRED_AT,
            },
        ],
    ])("accepts the %s payload", (_, payload) => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse(payload).success).toBe(true);
    });

    it.each([
        ["REFUND_REQUESTED", { type: "REFUND_REQUESTED" }],
        [
            "an overbooking alert without nights",
            {
                type: "OVERBOOKING_LIMIT_REACHED",
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: [],
                occurredAt: OCCURRED_AT,
            },
        ],
    ])("refuses %s", (_, payload) => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse(payload).success).toBe(false);
    });
});
