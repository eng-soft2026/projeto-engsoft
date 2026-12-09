import { describe, expect, it, vi } from "vitest";
import { ServiceUnavailableError } from "../../src/lib/errors.js";
import { PermanentJobError } from "../../src/modules/jobs/permanent-job-error.js";
import { PaymentRefusedError } from "../../src/modules/payments/stripe-gateway.js";
import {
    createRefundService,
    REFUND_DISPATCH_BATCH_SIZE,
    REFUND_DISPATCH_GRACE_MS,
} from "../../src/services/refund-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const NOW = "2026-12-09T12:00:00.000Z";
const CLIENT = Object.freeze({ name: "transaction-client" });
const REFUND_ID = "11111111-1111-4111-8111-111111111111";
const RESERVATION_ID = "22222222-2222-4222-8222-222222222222";
const ROOM_ID = "33333333-3333-4333-8333-333333333333";
const USER_ID = "44444444-4444-4444-8444-444444444444";

function buildRefund(overrides = {}) {
    return {
        id: REFUND_ID,
        status: "REQUESTED",
        amount: "1100.00",
        reservationRoomId: ROOM_ID,
        paymentId: "payment-1",
        intentId: "pi_1",
        reservationId: RESERVATION_ID,
        userId: USER_ID,
        ...overrides,
    };
}

function buildContext({ refund = buildRefund(), stripeRefunds = [] } = {}) {
    const stored = refund ? { ...refund } : null;
    const issuedStripeRefunds = new Map(
        stripeRefunds.map((item) => [item.refundId, item]),
    );
    const open = ["REQUESTED", "PROCESSING", "FAILED"];
    const dependencies = {
        paymentRepository: { listPaidWithRefunds: vi.fn(async () => []) },
        refundRepository: {
            createRequested: vi.fn(async (refunds) =>
                refunds.map((_, index) => `refund-${index + 1}`),
            ),
            findForProcessing: vi.fn(async () => stored && { ...stored }),
            markProcessingIfOpen: vi.fn(async () => {
                const isOpen = open.includes(stored.status);
                stored.status = isOpen ? "PROCESSING" : stored.status;
                return isOpen;
            }),
            markCompletedIfOpen: vi.fn(async (_id, stripeRefundId) => {
                if (!open.includes(stored.status)) {
                    return false;
                }
                Object.assign(stored, { status: "COMPLETED", stripeRefundId });
                return true;
            }),
            markFailedIfOpen: vi.fn(async () => {
                if (!["REQUESTED", "PROCESSING"].includes(stored.status)) {
                    return false;
                }
                stored.status = "FAILED";
                return true;
            }),
            listRequestedIds: vi.fn(async () => [REFUND_ID]),
        },
        stripeGateway: {
            refundPayment: vi.fn(async ({ refundId }) => {
                const issued = issuedStripeRefunds.get(refundId) ?? {
                    refundId,
                    id: `re_${issuedStripeRefunds.size + 1}`,
                    status: "succeeded",
                };
                issuedStripeRefunds.set(refundId, issued);
                return { id: issued.id, status: issued.status };
            }),
        },
        jobPublisher: { publish: vi.fn(async () => {}) },
        refundEvents: { publish: vi.fn(async () => {}) },
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };
    const service = createRefundService({
        ...dependencies,
        clock: createFakeClock(NOW).now,
    });
    return { ...dependencies, service, stored, issuedStripeRefunds };
}

describe("processRefund", () => {
    it("refunds the full amount at Stripe and completes the refund", async () => {
        const context = buildContext();

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).resolves.toEqual({ outcome: "COMPLETED" });

        expect(context.stripeGateway.refundPayment).toHaveBeenCalledWith({
            refundId: REFUND_ID,
            intentId: "pi_1",
            amount: "1100.00",
        });
        expect(context.stored).toMatchObject({
            status: "COMPLETED",
            stripeRefundId: "re_1",
        });
        expect(context.refundEvents.publish).toHaveBeenCalledWith({
            type: "REFUND_UPDATED",
            refundId: REFUND_ID,
            reservationId: RESERVATION_ID,
            reservationRoomId: ROOM_ID,
            userId: USER_ID,
            amount: "1100.00",
            status: "COMPLETED",
            occurredAt: new Date(NOW),
        });
    });

    it("does not refund twice when the job runs again", async () => {
        const context = buildContext();

        await context.service.processRefund(REFUND_ID, { attempt: 1 });
        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).resolves.toEqual({ outcome: "ALREADY_COMPLETED" });

        expect(context.stripeGateway.refundPayment).toHaveBeenCalledTimes(1);
        expect(context.issuedStripeRefunds.size).toBe(1);
        expect(context.refundEvents.publish).toHaveBeenCalledTimes(1);
    });

    it("reuses the Stripe refund when the row was not saved after the call", async () => {
        const context = buildContext({
            stripeRefunds: [
                { refundId: REFUND_ID, id: "re_existing", status: "succeeded" },
            ],
        });

        await context.service.processRefund(REFUND_ID, { attempt: 2 });

        expect(context.stored.stripeRefundId).toBe("re_existing");
        expect(context.issuedStripeRefunds.size).toBe(1);
    });

    it("lets a transient failure reach the worker so the job is retried", async () => {
        const context = buildContext();
        context.stripeGateway.refundPayment.mockRejectedValueOnce(
            new ServiceUnavailableError("indisponível"),
        );

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).rejects.toBeInstanceOf(ServiceUnavailableError);

        expect(context.stored.status).toBe("PROCESSING");
        expect(context.refundEvents.publish).not.toHaveBeenCalled();

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 2 }),
        ).resolves.toEqual({ outcome: "COMPLETED" });
        expect(context.stored.status).toBe("COMPLETED");
    });

    it("retries a refund that Stripe has not settled yet", async () => {
        const context = buildContext({
            stripeRefunds: [
                { refundId: REFUND_ID, id: "re_1", status: "pending" },
            ],
        });

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).rejects.toThrow("Stripe refund is pending");

        expect(context.stored.status).toBe("PROCESSING");
    });

    it("marks the refund failed and tells the customer on the last attempt", async () => {
        const context = buildContext();
        context.stripeGateway.refundPayment.mockRejectedValue(
            new ServiceUnavailableError("indisponível"),
        );

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 3 }),
        ).rejects.toBeInstanceOf(ServiceUnavailableError);

        expect(context.stored.status).toBe("FAILED");
        expect(context.refundEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({ status: "FAILED" }),
        );
    });

    it.each([
        ["Stripe refuses it", new PaymentRefusedError(), null],
        ["the Stripe refund failed", null, "failed"],
    ])(
        "fails permanently when %s",
        async (_label, stripeError, stripeStatus) => {
            const context = buildContext({
                stripeRefunds: stripeStatus
                    ? [
                          {
                              refundId: REFUND_ID,
                              id: "re_1",
                              status: stripeStatus,
                          },
                      ]
                    : [],
            });
            if (stripeError) {
                context.stripeGateway.refundPayment.mockRejectedValue(
                    stripeError,
                );
            }

            await expect(
                context.service.processRefund(REFUND_ID, { attempt: 1 }),
            ).rejects.toBeInstanceOf(PermanentJobError);

            expect(context.stored.status).toBe("FAILED");
        },
    );

    it("processes again a failed refund requeued by an admin", async () => {
        const context = buildContext({
            refund: buildRefund({ status: "FAILED" }),
        });

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).resolves.toEqual({ outcome: "COMPLETED" });
    });

    it("fails permanently for an unknown refund", async () => {
        const context = buildContext({ refund: null });

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(context.stripeGateway.refundPayment).not.toHaveBeenCalled();
    });

    it("fails permanently when the payment has no intent", async () => {
        const context = buildContext({
            refund: buildRefund({ intentId: null }),
        });

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(context.stored.status).toBe("FAILED");
        expect(context.stripeGateway.refundPayment).not.toHaveBeenCalled();
    });

    it("keeps the refund completed when the notification fails", async () => {
        const context = buildContext();
        context.refundEvents.publish.mockRejectedValue(new Error("broker"));

        await expect(
            context.service.processRefund(REFUND_ID, { attempt: 1 }),
        ).resolves.toEqual({ outcome: "COMPLETED" });
        expect(context.logger.error).toHaveBeenCalled();
    });
});

describe("requestRoomRefunds", () => {
    const ROOM = Object.freeze({
        reservationRoomId: ROOM_ID,
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        amount: "1100.00",
    });

    it("creates one requested refund on the payment that paid the room", async () => {
        const context = buildContext();
        context.paymentRepository.listPaidWithRefunds.mockResolvedValue([
            {
                id: "payment-before",
                amount: "1100.00",
                createdAt: new Date("2026-11-30T10:00:00.000Z"),
                refunds: [],
            },
            {
                id: "payment-1",
                amount: "1100.00",
                createdAt: new Date("2026-12-01T10:05:00.000Z"),
                refunds: [],
            },
        ]);

        await expect(
            context.service.requestRoomRefunds(RESERVATION_ID, [ROOM], CLIENT),
        ).resolves.toEqual(["refund-1"]);

        expect(
            context.paymentRepository.listPaidWithRefunds,
        ).toHaveBeenCalledWith(RESERVATION_ID, CLIENT);
        expect(context.refundRepository.createRequested).toHaveBeenCalledWith(
            [
                {
                    paymentId: "payment-1",
                    reservationRoomId: ROOM_ID,
                    amount: "1100.00",
                },
            ],
            CLIENT,
        );
    });

    it("does not request the room again on a payment that already refunds it", async () => {
        const context = buildContext();
        context.paymentRepository.listPaidWithRefunds.mockResolvedValue([
            {
                id: "payment-1",
                amount: "1100.00",
                createdAt: new Date("2026-12-01T10:05:00.000Z"),
                refunds: [{ reservationRoomId: ROOM_ID, amount: "1100.00" }],
            },
        ]);

        await context.service.requestRoomRefunds(
            RESERVATION_ID,
            [ROOM],
            CLIENT,
        );

        expect(context.refundRepository.createRequested).toHaveBeenCalledWith(
            [],
            CLIENT,
        );
        expect(context.logger.warn).toHaveBeenCalled();
    });

    it("refuses with 409 and writes nothing when the refunds pass the paid amount (RF093)", async () => {
        const context = buildContext();
        context.paymentRepository.listPaidWithRefunds.mockResolvedValue([
            {
                id: "payment-1",
                amount: "1650.00",
                createdAt: new Date("2026-12-01T10:05:00.000Z"),
                refunds: [
                    { reservationRoomId: "other-room", amount: "550.00" },
                ],
            },
        ]);

        await expect(
            context.service.requestRoomRefunds(RESERVATION_ID, [ROOM], CLIENT),
        ).rejects.toMatchObject({
            name: "ConflictError",
            code: "REFUND_FAILED",
        });
        expect(context.refundRepository.createRequested).not.toHaveBeenCalled();
    });

    it("does nothing without rooms", async () => {
        const context = buildContext();

        await expect(
            context.service.requestRoomRefunds(RESERVATION_ID, [], CLIENT),
        ).resolves.toEqual([]);
        expect(
            context.paymentRepository.listPaidWithRefunds,
        ).not.toHaveBeenCalled();
    });
});

describe("dispatching refund jobs", () => {
    it("publishes one job per refund with the refund id as job id", async () => {
        const context = buildContext();

        await context.service.dispatchRefunds([REFUND_ID]);

        expect(context.jobPublisher.publish).toHaveBeenCalledWith(
            "refund.process",
            { refundId: REFUND_ID },
            { jobId: REFUND_ID },
        );
    });

    it("only logs a publish failure after the commit", async () => {
        const context = buildContext();
        context.jobPublisher.publish.mockRejectedValue(new Error("broker"));

        await expect(
            context.service.dispatchRefunds([REFUND_ID]),
        ).resolves.toBeUndefined();
        expect(context.logger.error).toHaveBeenCalled();
    });

    it("republishes requested refunds left behind after the grace period", async () => {
        const context = buildContext();

        await expect(context.service.dispatchStaleRefunds()).resolves.toEqual({
            dispatchedCount: 1,
        });

        expect(context.refundRepository.listRequestedIds).toHaveBeenCalledWith({
            createdBefore: new Date(
                new Date(NOW).getTime() - REFUND_DISPATCH_GRACE_MS,
            ),
            take: REFUND_DISPATCH_BATCH_SIZE,
        });
        expect(context.jobPublisher.publish).toHaveBeenCalledWith(
            "refund.process",
            { refundId: REFUND_ID },
            { jobId: REFUND_ID },
        );
    });

    it("lets the sweep fail so the job is retried", async () => {
        const context = buildContext();
        context.jobPublisher.publish.mockRejectedValue(new Error("broker"));

        await expect(context.service.dispatchStaleRefunds()).rejects.toThrow(
            "broker",
        );
    });

    it("tells the scheduler when requested refunds are waiting", async () => {
        const context = buildContext();

        await expect(context.service.hasStaleRequestedRefunds()).resolves.toBe(
            true,
        );

        context.refundRepository.listRequestedIds.mockResolvedValue([]);
        await expect(context.service.hasStaleRequestedRefunds()).resolves.toBe(
            false,
        );
    });
});
