import { describe, expect, it, vi } from "vitest";
import { ServiceUnavailableError } from "../../src/lib/errors.js";
import { PaymentRefusedError } from "../../src/modules/payments/stripe-gateway.js";
import { createPaymentService } from "../../src/services/payment-service.js";
import {
    buildPaymentIntentInput,
    createFakeClock,
} from "../helpers/factories/index.js";

const CUSTOMER = { id: "customer-1", role: "CUSTOMER" };
const NOW = "2026-12-09T12:00:00.000Z";
const HOLD_EXPIRES_AT = new Date("2026-12-09T12:10:00.000Z");
const INPUT = buildPaymentIntentInput();

function createFakePaymentRepository(initialPayments) {
    const payments = initialPayments.map((payment) => ({ ...payment }));

    function updateIfPending(id, data) {
        const payment = payments.find((item) => item.id === id);
        if (payment?.status !== "PENDING") {
            return false;
        }
        Object.assign(payment, data);
        return true;
    }

    return {
        payments,
        listOpen: vi.fn(async () =>
            payments.filter(({ status }) =>
                ["PENDING", "PROCESSING"].includes(status),
            ),
        ),
        createPending: vi.fn(async (data) => {
            const payment = {
                id: `payment-${payments.length + 1}`,
                status: "PENDING",
                stripePaymentIntentId: null,
                ...data,
            };
            payments.push(payment);
            return payment;
        }),
        attachIntentIfPending: vi.fn(async (id, intentId) =>
            updateIfPending(id, { stripePaymentIntentId: intentId }),
        ),
        markCancelledIfPending: vi.fn(async (id) =>
            updateIfPending(id, { status: "CANCELLED" }),
        ),
        markFailedIfPending: vi.fn(async (id) =>
            updateIfPending(id, { status: "FAILED" }),
        ),
    };
}

function buildIntent(overrides = {}) {
    return {
        id: "pi_new",
        status: "requires_payment_method",
        clientSecret: "segredo-do-cliente",
        ...overrides,
    };
}

function buildPayment(overrides = {}) {
    return {
        id: "payment-1",
        reservationId: INPUT.reservationId,
        method: "CREDIT_CARD",
        installments: 1,
        amount: "2200.00",
        status: "PENDING",
        stripePaymentIntentId: "pi_old",
        ...overrides,
    };
}

function buildContext({ reservation = {}, payments = [] } = {}) {
    const steps = [];
    const paymentRepository = createFakePaymentRepository(payments);
    const reservationRepository = {
        lockForUpdate: vi.fn(async () => steps.push("lock")),
        findForPayment: vi.fn(async () => {
            steps.push("read");
            return reservation === null
                ? null
                : {
                      id: INPUT.reservationId,
                      userId: CUSTOMER.id,
                      status: "PENDING_PAYMENT",
                      holdExpiresAt: HOLD_EXPIRES_AT,
                      grossAmount: "2000.00",
                      totalAmount: "2200.00",
                      ...reservation,
                  };
        }),
    };
    const stripeGateway = {
        createIntent: vi.fn(async () => buildIntent()),
        retrieveIntent: vi.fn(async (id) => buildIntent({ id })),
        cancelIntent: vi.fn(async (id) =>
            buildIntent({ id, status: "canceled" }),
        ),
    };
    const logger = { warn: vi.fn() };
    const service = createPaymentService({
        logger,
        paymentRepository,
        reservationRepository,
        stripeGateway,
        transactionRunner: { run: (work) => work({}) },
        clock: createFakeClock(NOW).now,
    });
    return {
        paymentRepository,
        stripeGateway,
        logger,
        steps,
        payments: paymentRepository.payments,
        createIntent: (input = INPUT) => service.createIntent(CUSTOMER, input),
        cancelOpenPayments: () =>
            service.cancelOpenPayments(INPUT.reservationId),
    };
}

describe("createPaymentService.createIntent", () => {
    it("charges the reservation total and ignores any amount of the client", async () => {
        const context = buildContext();

        const result = await context.createIntent({ ...INPUT, amount: "0.01" });

        expect(result).toEqual({
            isCreated: true,
            payment: {
                id: "payment-1",
                reservationId: INPUT.reservationId,
                method: "CREDIT_CARD",
                installments: 1,
                amount: "2200.00",
                status: "PENDING",
                holdExpiresAt: HOLD_EXPIRES_AT.toISOString(),
                clientSecret: "segredo-do-cliente",
            },
        });
        expect(context.stripeGateway.createIntent).toHaveBeenCalledWith({
            paymentId: "payment-1",
            reservationId: INPUT.reservationId,
            method: "CREDIT_CARD",
            amount: "2200.00",
            expiresAt: null,
        });
        expect(context.payments[0].stripePaymentIntentId).toBe("pi_new");
        expect(context.steps).toEqual(["lock", "read"]);
    });

    it("makes a PIX expire with the hold", async () => {
        const context = buildContext();

        await context.createIntent({ ...INPUT, method: "PIX" });

        expect(context.stripeGateway.createIntent).toHaveBeenCalledWith(
            expect.objectContaining({
                method: "PIX",
                expiresAt: HOLD_EXPIRES_AT,
            }),
        );
    });

    it("refuses a PIX when the hold ends in less than a minute", async () => {
        const context = buildContext({
            reservation: {
                holdExpiresAt: new Date("2026-12-09T12:00:59.999Z"),
            },
        });

        await expect(
            context.createIntent({ ...INPUT, method: "PIX" }),
        ).rejects.toMatchObject({ code: "PAYMENT_FAILED" });

        expect(context.payments).toEqual([]);
        expect(context.stripeGateway.createIntent).not.toHaveBeenCalled();
    });

    it("stores the installments", async () => {
        const context = buildContext();

        await context.createIntent({ ...INPUT, installments: 12 });

        expect(context.payments[0].installments).toBe(12);
    });

    it.each([
        ["a missing reservation", null, "RESERVATION_NOT_FOUND"],
        [
            "the reservation of another customer",
            { userId: "customer-2", status: "CONFIRMED" },
            "RESERVATION_NOT_FOUND",
        ],
        [
            "a confirmed reservation",
            { status: "CONFIRMED" },
            "INVALID_RESERVATION_STATUS",
        ],
        ["an expired hold", { holdExpiresAt: new Date(NOW) }, "HOLD_EXPIRED"],
    ])("refuses %s", async (_label, reservation, code) => {
        const context = buildContext({ reservation });

        await expect(context.createIntent()).rejects.toMatchObject({ code });

        expect(context.payments).toEqual([]);
        expect(context.stripeGateway.createIntent).not.toHaveBeenCalled();
    });

    it("refuses installments up to R$ 1.500,00 gross", async () => {
        const context = buildContext({
            reservation: { grossAmount: "1500.00", totalAmount: "1650.00" },
        });

        await expect(
            context.createIntent({ ...INPUT, installments: 2 }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        expect(context.payments).toEqual([]);
    });

    it("returns the same payment when the request is repeated", async () => {
        const context = buildContext({ payments: [buildPayment()] });

        const result = await context.createIntent();

        expect(result.isCreated).toBe(false);
        expect(result.payment.id).toBe("payment-1");
        expect(context.stripeGateway.retrieveIntent).toHaveBeenCalledWith(
            "pi_old",
        );
        expect(context.stripeGateway.createIntent).not.toHaveBeenCalled();
        expect(context.payments).toHaveLength(1);
    });

    it("creates the missing intent of a payment interrupted before", async () => {
        const context = buildContext();
        context.stripeGateway.createIntent.mockRejectedValueOnce(
            new ServiceUnavailableError("indisponível"),
        );
        await expect(context.createIntent()).rejects.toMatchObject({
            code: "SERVICE_UNAVAILABLE",
        });

        const result = await context.createIntent();

        expect(result.isCreated).toBe(false);
        expect(
            context.stripeGateway.createIntent.mock.calls.map(
                ([{ paymentId }]) => paymentId,
            ),
        ).toEqual(["payment-1", "payment-1"]);
        expect(context.payments).toHaveLength(1);
    });

    it("cancels the previous intent before opening another method", async () => {
        const context = buildContext({ payments: [buildPayment()] });

        const result = await context.createIntent({ ...INPUT, method: "PIX" });

        expect(result).toMatchObject({
            isCreated: true,
            payment: { id: "payment-2", method: "PIX" },
        });
        expect(context.stripeGateway.cancelIntent).toHaveBeenCalledWith(
            "pi_old",
        );
        expect(
            context.stripeGateway.cancelIntent.mock.invocationCallOrder[0],
        ).toBeLessThan(
            context.stripeGateway.createIntent.mock.invocationCallOrder[0],
        );
        expect(context.payments.map(({ status }) => status)).toEqual([
            "CANCELLED",
            "PENDING",
        ]);
    });

    it("replaces a payment that never reached Stripe without calling it", async () => {
        const context = buildContext({
            payments: [buildPayment({ stripePaymentIntentId: null })],
        });

        await context.createIntent({ ...INPUT, method: "PIX" });

        expect(context.stripeGateway.cancelIntent).not.toHaveBeenCalled();
        expect(context.payments[0].status).toBe("CANCELLED");
    });

    it("does not open a second payment when the first can no longer be cancelled", async () => {
        const context = buildContext({ payments: [buildPayment()] });
        context.stripeGateway.cancelIntent.mockResolvedValue(
            buildIntent({ status: "succeeded" }),
        );

        await expect(
            context.createIntent({ ...INPUT, method: "PIX" }),
        ).rejects.toMatchObject({ code: "PAYMENT_IN_PROGRESS" });

        expect(context.payments).toEqual([buildPayment()]);
    });

    it.each(["processing", "succeeded"])(
        "refuses to pay again an intent in %s",
        async (status) => {
            const context = buildContext({ payments: [buildPayment()] });
            context.stripeGateway.retrieveIntent.mockResolvedValue(
                buildIntent({ status }),
            );

            await expect(context.createIntent()).rejects.toMatchObject({
                code: "PAYMENT_IN_PROGRESS",
            });
        },
    );

    it("refuses another payment while one is PROCESSING", async () => {
        const context = buildContext({
            payments: [buildPayment({ status: "PROCESSING" })],
        });

        await expect(
            context.createIntent({ ...INPUT, method: "PIX" }),
        ).rejects.toMatchObject({ code: "PAYMENT_IN_PROGRESS" });
    });

    it("opens a new attempt when the intent was cancelled at Stripe", async () => {
        const context = buildContext({ payments: [buildPayment()] });
        context.stripeGateway.retrieveIntent.mockResolvedValue(
            buildIntent({ status: "canceled" }),
        );

        const result = await context.createIntent();

        expect(result.payment.id).toBe("payment-2");
        expect(context.payments[0].status).toBe("CANCELLED");
    });

    it("keeps the refused attempt as FAILED", async () => {
        const context = buildContext();
        context.stripeGateway.createIntent.mockRejectedValue(
            new PaymentRefusedError(),
        );

        await expect(
            context.createIntent({ ...INPUT, method: "PIX" }),
        ).rejects.toMatchObject({ code: "PAYMENT_FAILED" });

        expect(context.payments[0].status).toBe("FAILED");
    });

    it("cancels the new intent when another request replaced the payment", async () => {
        const context = buildContext();
        context.stripeGateway.createIntent.mockImplementation(async () => {
            context.payments[0].status = "CANCELLED";
            return buildIntent();
        });

        await expect(context.createIntent()).rejects.toMatchObject({
            code: "PAYMENT_IN_PROGRESS",
        });

        expect(context.stripeGateway.cancelIntent).toHaveBeenCalledWith(
            "pi_new",
        );
    });

    it("gives up when the payments keep being replaced", async () => {
        const context = buildContext();
        context.stripeGateway.createIntent.mockResolvedValue(
            buildIntent({ status: "canceled" }),
        );

        await expect(context.createIntent()).rejects.toMatchObject({
            code: "PAYMENT_IN_PROGRESS",
        });

        expect(context.stripeGateway.createIntent).toHaveBeenCalledTimes(3);
    });
});

describe("createPaymentService.cancelOpenPayments", () => {
    it("cancels the open payments at Stripe and leaves the others", async () => {
        const context = buildContext({
            payments: [
                buildPayment({ id: "payment-1", status: "FAILED" }),
                buildPayment({
                    id: "payment-2",
                    stripePaymentIntentId: "pi_open",
                }),
                buildPayment({
                    id: "payment-3",
                    stripePaymentIntentId: null,
                }),
            ],
        });

        await context.cancelOpenPayments();

        expect(context.stripeGateway.cancelIntent.mock.calls).toEqual([
            ["pi_open"],
        ]);
        expect(context.payments.map(({ status }) => status)).toEqual([
            "FAILED",
            "CANCELLED",
            "CANCELLED",
        ]);
    });

    it("keeps open what Stripe could not cancel and goes on", async () => {
        const context = buildContext({
            payments: [
                buildPayment({ id: "payment-1" }),
                buildPayment({ id: "payment-2" }),
                buildPayment({ id: "payment-3" }),
            ],
        });
        context.stripeGateway.cancelIntent
            .mockRejectedValueOnce(new ServiceUnavailableError("indisponível"))
            .mockResolvedValueOnce(buildIntent({ status: "succeeded" }));

        await context.cancelOpenPayments();

        expect(context.payments.map(({ status }) => status)).toEqual([
            "PENDING",
            "PENDING",
            "CANCELLED",
        ]);
        expect(context.logger.warn).toHaveBeenCalledTimes(2);
    });
});
