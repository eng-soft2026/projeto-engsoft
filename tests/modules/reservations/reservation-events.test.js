import { describe, expect, it, vi } from "vitest";
import {
    buildOverbookingLimitReachedEvent,
    buildRefundRequestedEvent,
    buildReservationChangedEvent,
    buildReservationCreatedEvent,
    buildReservationRoomCancelledEvent,
    createReservationEventPublisher,
    noopReservationEventPublisher,
} from "../../../src/modules/reservations/reservation-events.js";

const RESERVATION_ID = "11111111-1111-4111-8111-111111111111";
const ROOM_ITEM_ID = "22222222-2222-4222-8222-222222222222";
const CUSTOMER_ID = "33333333-3333-4333-8333-333333333333";
const MANAGER_ID = "44444444-4444-4444-8444-444444444444";
const UNIT_ID = "55555555-5555-4555-8555-555555555555";
const OCCURRED_AT = new Date("2026-12-09T12:00:00.000Z");

function createPublisher() {
    const jobPublisher = { publish: vi.fn(async () => {}) };
    return {
        jobPublisher,
        publisher: createReservationEventPublisher({ jobPublisher }),
    };
}

describe("createReservationEventPublisher (doc 13)", () => {
    it.each([
        [
            "RESERVATION_CREATED",
            buildReservationCreatedEvent({
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                code: "RSV-ABC123",
                occurredAt: OCCURRED_AT,
            }),
            {
                type: "RESERVATION_CREATED",
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                code: "RSV-ABC123",
                occurredAt: OCCURRED_AT.toISOString(),
            },
        ],
        [
            "RESERVATION_ROOM_CANCELLED",
            buildReservationRoomCancelledEvent({
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_ID,
                userId: CUSTOMER_ID,
                cancelledByUserId: MANAGER_ID,
                cancelledByRole: "MANAGER",
                reservationStatus: "CANCELLED",
                reason: "Manutenção no quarto",
                occurredAt: OCCURRED_AT,
            }),
            {
                type: "RESERVATION_ROOM_CANCELLED",
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_ID,
                userId: CUSTOMER_ID,
                cancelledByUserId: MANAGER_ID,
                cancelledByRole: "MANAGER",
                reservationStatus: "CANCELLED",
                reason: "Manutenção no quarto",
                occurredAt: OCCURRED_AT.toISOString(),
            },
        ],
        [
            "RESERVATION_CHANGED",
            buildReservationChangedEvent({
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                changeType: "STAY",
                reservationStatus: "PENDING_PAYMENT",
                occurredAt: OCCURRED_AT,
            }),
            {
                type: "RESERVATION_CHANGED",
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                changeType: "STAY",
                reservationStatus: "PENDING_PAYMENT",
                occurredAt: OCCURRED_AT.toISOString(),
            },
        ],
        [
            "OVERBOOKING_LIMIT_REACHED",
            buildOverbookingLimitReachedEvent({
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: [
                    new Date("2026-12-20T00:00:00.000Z"),
                    new Date("2026-12-21T00:00:00.000Z"),
                ],
                occurredAt: OCCURRED_AT,
            }),
            {
                type: "OVERBOOKING_LIMIT_REACHED",
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: ["2026-12-20", "2026-12-21"],
                occurredAt: OCCURRED_AT.toISOString(),
            },
        ],
    ])(
        "publishes %s to the notifications.dispatch queue",
        async (_, event, payload) => {
            const { publisher, jobPublisher } = createPublisher();

            await publisher.publish(event);

            expect(jobPublisher.publish).toHaveBeenCalledWith(
                "notifications.dispatch",
                payload,
            );
        },
    );

    it("defaults the cancellation reason to null", () => {
        const event = buildReservationRoomCancelledEvent({
            reservationId: RESERVATION_ID,
            reservationRoomId: ROOM_ITEM_ID,
            userId: CUSTOMER_ID,
            cancelledByUserId: CUSTOMER_ID,
            cancelledByRole: "CUSTOMER",
            reservationStatus: "PARTIALLY_CANCELLED",
        });

        expect(event.reason).toBeNull();
    });

    it("does not send REFUND_REQUESTED to notifications (refunds are BE-93)", async () => {
        const { publisher, jobPublisher } = createPublisher();

        await publisher.publish(
            buildRefundRequestedEvent({
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_ID,
                userId: CUSTOMER_ID,
                amount: "440.00",
                occurredAt: OCCURRED_AT,
            }),
        );

        expect(jobPublisher.publish).not.toHaveBeenCalled();
    });

    it("refuses an invalid event before publishing", async () => {
        const { publisher, jobPublisher } = createPublisher();

        await expect(
            publisher.publish(
                buildReservationCreatedEvent({
                    reservationId: "reservation-1",
                    userId: CUSTOMER_ID,
                    code: "RSV-ABC123",
                    occurredAt: OCCURRED_AT,
                }),
            ),
        ).rejects.toThrow();
        expect(jobPublisher.publish).not.toHaveBeenCalled();
    });
});

describe("reservation event defaults", () => {
    it("stamps occurredAt with the current time when omitted", () => {
        const before = Date.now();
        const events = [
            buildReservationCreatedEvent({
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                code: "AB12CD34",
            }),
            buildReservationRoomCancelledEvent({
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_ID,
                userId: CUSTOMER_ID,
                cancelledByUserId: MANAGER_ID,
                cancelledByRole: "MANAGER",
                reservationStatus: "CANCELLED",
            }),
            buildReservationChangedEvent({
                reservationId: RESERVATION_ID,
                userId: CUSTOMER_ID,
                changeType: "GUESTS",
                reservationStatus: "CONFIRMED",
            }),
            buildRefundRequestedEvent({
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_ID,
                userId: CUSTOMER_ID,
                amount: "100.00",
            }),
            buildOverbookingLimitReachedEvent({
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: [new Date("2026-12-10T00:00:00.000Z")],
            }),
        ];

        for (const event of events) {
            expect(event.occurredAt).toBeInstanceOf(Date);
            expect(event.occurredAt.getTime()).toBeGreaterThanOrEqual(before);
        }
    });

    it("lets the noop publisher accept any event without effects", async () => {
        await expect(
            noopReservationEventPublisher.publish({ type: "ANY" }),
        ).resolves.toBeUndefined();
    });
});
