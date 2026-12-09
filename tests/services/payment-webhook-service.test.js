import { describe, expect, it, vi } from "vitest";
import { ConflictError } from "../../src/lib/errors.js";
import { createPaymentWebhookService } from "../../src/services/payment-webhook-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const NOW = "2026-12-09T12:00:00.000Z";
const CLIENT = Object.freeze({ name: "transaction" });
const SUCCEEDED = "payment_intent.succeeded";
const FAILED = "payment_intent.payment_failed";
const EVENT_DATA = Object.freeze({
    paymentId: "payment-1",
    reservationId: "reservation-1",
    userId: "customer-1",
    code: "ABCD2345",
    occurredAt: new Date(NOW),
});

function buildEvent(overrides = {}) {
    return {
        id: "evt_1",
        type: SUCCEEDED,
        intentId: "pi_1",
        payload: { id: "evt_1" },
        ...overrides,
    };
}

function buildRoom(id, overrides = {}) {
    return {
        id,
        roomId: `room-${id}`,
        status: "PENDING_PAYMENT",
        totalPrice: "1100.00",
        createdAt: new Date("2026-12-09T11:50:00.000Z"),
        cancelledAt: null,
        ...overrides,
    };
}

function buildContext({ payment = {}, reservation = {} } = {}) {
    const steps = [];
    const events = new Set();
    const storedPayment = {
        id: "payment-1",
        reservationId: "reservation-1",
        userId: "customer-1",
        reservationCode: "ABCD2345",
        unitId: "unit-1",
        status: "PENDING",
        amount: "2200.00",
        stripePaymentIntentId: "pi_1",
        createdAt: new Date("2026-12-09T11:55:00.000Z"),
        ...payment,
    };
    const storedReservation = {
        id: "reservation-1",
        status: "PENDING_PAYMENT",
        holdExpiresAt: new Date("2026-12-09T12:05:00.000Z"),
        totalAmount: "2200.00",
        checkIn: new Date("2026-12-20T00:00:00.000Z"),
        checkOut: new Date("2026-12-22T00:00:00.000Z"),
        rooms: [buildRoom("a"), buildRoom("b")],
        ...reservation,
    };
    const dependencies = {
        stripeGateway: {
            parseWebhookEvent: vi.fn((event) => event),
            cancelIntent: vi.fn(async () => ({ status: "canceled" })),
        },
        stripeWebhookEventRepository: {
            createProcessed: vi.fn(async ({ stripeEventId }) => {
                steps.push("event");
                if (events.has(stripeEventId)) {
                    throw Object.assign(new Error("duplicate"), {
                        code: "P2002",
                    });
                }
                events.add(stripeEventId);
            }),
        },
        paymentRepository: {
            findByIntentId: vi.fn(async (intentId) =>
                intentId === "pi_1" ? { ...storedPayment } : null,
            ),
            markPaidIfUnpaid: vi.fn(async () => {
                const isUnpaid = storedPayment.status !== "PAID";
                storedPayment.status = "PAID";
                return isUnpaid;
            }),
            markFailedIfPending: vi.fn(async () => {
                if (storedPayment.status !== "PENDING") {
                    return false;
                }
                storedPayment.status = "FAILED";
                return true;
            }),
        },
        refundRepository: {
            createRequested: vi.fn(async (refunds) =>
                refunds.map(
                    ({ reservationRoomId }) => `refund-${reservationRoomId}`,
                ),
            ),
        },
        refunds: { dispatchRefunds: vi.fn(async () => {}) },
        reservationRepository: {
            lockForUpdate: vi.fn(async () => steps.push("reservation")),
            findForSettlement: vi.fn(async () => storedReservation),
            updateStatusIfCurrent: vi.fn(async () => true),
            updateRoomsStatus: vi.fn(async () => 2),
        },
        availabilityService: { assertRoomsAvailable: vi.fn(async () => {}) },
        overbookingService: {
            lockUnit: vi.fn(async () => steps.push("unit")),
        },
        paymentEvents: { publish: vi.fn(async () => {}) },
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };
    const service = createPaymentWebhookService({
        ...dependencies,
        transactionRunner: { run: (work) => work(CLIENT) },
        clock: createFakeClock(NOW).now,
    });
    return {
        ...dependencies,
        steps,
        payment: storedPayment,
        send: (event) => service.processWebhook(event, "assinatura"),
    };
}

function expectReservationUntouched({ reservationRepository }) {
    expect(reservationRepository.updateStatusIfCurrent).not.toHaveBeenCalled();
    expect(reservationRepository.updateRoomsStatus).not.toHaveBeenCalled();
}

describe("payment_intent.succeeded", () => {
    it("pays, confirms the reservation and its rooms and tells it once", async () => {
        const context = buildContext();

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "CONFIRMED",
        });

        expect(context.steps).toEqual(["unit", "reservation", "event"]);
        expect(context.payment.status).toBe("PAID");
        expect(context.refunds.dispatchRefunds).not.toHaveBeenCalled();
        expect(
            context.stripeWebhookEventRepository.createProcessed,
        ).toHaveBeenCalledWith(
            {
                stripeEventId: "evt_1",
                type: SUCCEEDED,
                payload: { id: "evt_1" },
                processedAt: new Date(NOW),
            },
            CLIENT,
        );
        expect(
            context.availabilityService.assertRoomsAvailable,
        ).toHaveBeenCalledWith(
            ["room-a", "room-b"],
            {
                checkIn: new Date("2026-12-20T00:00:00.000Z"),
                checkOut: new Date("2026-12-22T00:00:00.000Z"),
            },
            CLIENT,
            { excludeReservationId: "reservation-1" },
        );
        expect(
            context.reservationRepository.updateStatusIfCurrent,
        ).toHaveBeenCalledWith(
            "reservation-1",
            "PENDING_PAYMENT",
            "CONFIRMED",
            CLIENT,
        );
        expect(
            context.reservationRepository.updateRoomsStatus,
        ).toHaveBeenCalledWith(
            "reservation-1",
            "PENDING_PAYMENT",
            "CONFIRMED",
            CLIENT,
        );
        expect(context.refundRepository.createRequested).not.toHaveBeenCalled();
        expect(context.paymentEvents.publish.mock.calls).toEqual([
            [{ type: "PAYMENT_CONFIRMED", ...EVENT_DATA }],
        ]);
    });

    it("has no effect when the event is repeated", async () => {
        const context = buildContext();
        await context.send(buildEvent());

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "DUPLICATE",
        });

        expect(
            context.paymentRepository.markPaidIfUnpaid,
        ).toHaveBeenCalledTimes(1);
        expect(context.paymentEvents.publish).toHaveBeenCalledTimes(1);
    });

    it("has no effect when another event already paid it", async () => {
        const context = buildContext({ payment: { status: "PAID" } });

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "UNCHANGED",
        });

        expectReservationUntouched(context);
        expect(context.refundRepository.createRequested).not.toHaveBeenCalled();
    });

    it.each([
        ["after the deadline", { holdExpiresAt: new Date(NOW) }],
        ["after the expiration job", { status: "CANCELLED" }],
        ["when another payment confirmed it", { status: "CONFIRMED" }],
        ["when the amount changed", { totalAmount: "2500.00" }],
    ])("requests a full refund %s", async (_label, reservation) => {
        const context = buildContext({ reservation });

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "REFUND_REQUESTED",
        });

        expect(context.payment.status).toBe("PAID");
        expectReservationUntouched(context);
        expect(context.refundRepository.createRequested).toHaveBeenCalledWith(
            [
                {
                    paymentId: "payment-1",
                    reservationRoomId: "a",
                    amount: "1100.00",
                },
                {
                    paymentId: "payment-1",
                    reservationRoomId: "b",
                    amount: "1100.00",
                },
            ],
            CLIENT,
        );
        expect(context.refunds.dispatchRefunds).toHaveBeenCalledWith([
            "refund-a",
            "refund-b",
        ]);
        expect(context.paymentEvents.publish).not.toHaveBeenCalled();
    });

    it("requests a refund when a room is no longer available", async () => {
        const context = buildContext();
        context.availabilityService.assertRoomsAvailable.mockRejectedValue(
            new ConflictError("ROOM_NOT_AVAILABLE", "indisponível"),
        );

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "REFUND_REQUESTED",
        });

        expectReservationUntouched(context);
    });

    it("confirms a payment whose refusal arrived first", async () => {
        const context = buildContext({ payment: { status: "FAILED" } });

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "CONFIRMED",
        });
    });

    it.each([
        [
            "recording the event",
            (context) =>
                context.stripeWebhookEventRepository.createProcessed.mockRejectedValue(
                    new Error("MySQL down"),
                ),
        ],
        [
            "checking the rooms",
            (context) =>
                context.availabilityService.assertRoomsAvailable.mockRejectedValue(
                    new Error("MySQL down"),
                ),
        ],
    ])("lets an error %s reach the route", async (_label, breakContext) => {
        const context = buildContext();
        breakContext(context);

        await expect(context.send(buildEvent())).rejects.toThrow("MySQL down");

        expect(context.paymentEvents.publish).not.toHaveBeenCalled();
    });

    it("keeps the confirmation when the event is not published", async () => {
        const context = buildContext();
        context.paymentEvents.publish.mockRejectedValue(new Error("offline"));

        await expect(context.send(buildEvent())).resolves.toEqual({
            outcome: "CONFIRMED",
        });

        expect(context.logger.error).toHaveBeenCalledWith(
            "Failed to publish payment event",
            expect.objectContaining({ type: "PAYMENT_CONFIRMED" }),
        );
    });
});

describe("payment_intent.payment_failed", () => {
    it("fails the attempt, cancels the intent and keeps the reservation", async () => {
        const context = buildContext();

        await expect(
            context.send(buildEvent({ type: FAILED })),
        ).resolves.toEqual({ outcome: "FAILED" });

        expect(context.payment.status).toBe("FAILED");
        expect(context.stripeGateway.cancelIntent).toHaveBeenCalledWith("pi_1");
        expectReservationUntouched(context);
        expect(context.paymentEvents.publish.mock.calls).toEqual([
            [{ type: "PAYMENT_FAILED", ...EVENT_DATA }],
        ]);
    });

    it("ignores a refusal that arrives after the approval", async () => {
        const context = buildContext();
        await context.send(buildEvent());

        await expect(
            context.send(buildEvent({ id: "evt_0", type: FAILED })),
        ).resolves.toEqual({ outcome: "UNCHANGED" });

        expect(context.payment.status).toBe("PAID");
        expect(context.stripeGateway.cancelIntent).not.toHaveBeenCalled();
    });

    it("does not fail the webhook when Stripe cannot cancel the intent", async () => {
        const context = buildContext();
        context.stripeGateway.cancelIntent.mockRejectedValue(
            new Error("offline"),
        );

        await expect(
            context.send(buildEvent({ type: FAILED })),
        ).resolves.toEqual({ outcome: "FAILED" });

        expect(context.logger.warn).toHaveBeenCalledWith(
            "Refused payment intent not cancelled",
            expect.objectContaining({ paymentId: "payment-1" }),
        );
    });
});

describe("ignored webhooks", () => {
    it.each([
        ["another type", { type: "payment_intent.created" }],
        ["an unknown payment", { intentId: "pi_other" }],
    ])("answers %s without storing it", async (_label, overrides) => {
        const context = buildContext();

        await expect(context.send(buildEvent(overrides))).resolves.toEqual({
            outcome: "IGNORED",
        });

        expect(context.steps).toEqual([]);
    });
});
