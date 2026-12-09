import { describe, expect, it, vi } from "vitest";
import { createNotificationDispatchHandler } from "../../../src/workers/handlers/notification-dispatch-handler.js";
import { createJobHandlerRegistry } from "../../../src/workers/job-handler-registry.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const HOTEL_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "55555555-5555-4555-8555-555555555555";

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
        dispatchHotelEvent: vi.fn(async () => ({ recipientCount: 1 })),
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

    it("dispatches the hotel event with the job id", async () => {
        const { handler, notificationDispatchService } = buildHandler();

        await handler.handle(EVENT, {
            jobId: JOB_ID,
            attempt: 1,
            correlationId: "req-1",
        });

        expect(
            notificationDispatchService.dispatchHotelEvent,
        ).toHaveBeenCalledWith(EVENT, { jobId: JOB_ID });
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
});
