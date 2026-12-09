import { describe, expect, it, vi } from "vitest";
import { ServiceUnavailableError } from "../../../src/lib/errors.js";
import {
    createStripeGateway,
    PaymentRefusedError,
} from "../../../src/modules/payments/stripe-gateway.js";

const StripeSdk = vi.hoisted(() =>
    vi.fn(function FakeStripe() {
        this.paymentIntents = { retrieve: async () => ({ id: "pi_1" }) };
    }),
);

vi.mock("stripe", () => ({ default: StripeSdk }));

const SECRET_KEY = "sk_test_fake";
const INTENT = Object.freeze({
    id: "pi_1",
    status: "requires_payment_method",
    client_secret: "segredo-do-cliente",
    amount: 110000,
});
const PAYMENT = Object.freeze({
    paymentId: "payment-1",
    reservationId: "reservation-1",
    method: "CREDIT_CARD",
    amount: "1100.00",
});

function buildStripeError(type, code) {
    return Object.assign(new Error(`message with ${SECRET_KEY}`), {
        type,
        code,
    });
}

function buildContext({ secretKey = SECRET_KEY } = {}) {
    const paymentIntents = {
        create: vi.fn(async () => INTENT),
        retrieve: vi.fn(async () => INTENT),
        cancel: vi.fn(async () => ({ ...INTENT, status: "canceled" })),
    };
    const refunds = {
        list: vi.fn(async () => ({ data: [] })),
        create: vi.fn(async () => ({ id: "re_1", status: "succeeded" })),
    };
    const createClient = vi.fn(() => ({ paymentIntents, refunds }));
    const logger = { error: vi.fn() };
    const gateway = createStripeGateway({
        getConfig: () => ({ secretKey }),
        createClient,
        logger,
    });
    return { gateway, paymentIntents, refunds, createClient, logger };
}

describe("createStripeGateway", () => {
    it.each([
        ["CREDIT_CARD", "card"],
        ["DEBIT_CARD", "card"],
        ["PIX", "pix"],
    ])("creates an intent in cents for %s", async (method, type) => {
        const { gateway, paymentIntents } = buildContext();

        const intent = await gateway.createIntent({ ...PAYMENT, method });

        expect(intent).toEqual({
            id: "pi_1",
            status: "requires_payment_method",
            clientSecret: "segredo-do-cliente",
        });
        expect(paymentIntents.create).toHaveBeenCalledWith(
            {
                amount: 110000,
                currency: "brl",
                payment_method_types: [type],
                metadata: {
                    paymentId: "payment-1",
                    reservationId: "reservation-1",
                },
            },
            { idempotencyKey: "payment-1" },
        );
    });

    it("makes a PIX expire at the given time", async () => {
        const { gateway, paymentIntents } = buildContext();

        await gateway.createIntent({
            ...PAYMENT,
            method: "PIX",
            expiresAt: new Date("2026-12-09T12:10:00.900Z"),
        });

        expect(paymentIntents.create).toHaveBeenCalledWith(
            expect.objectContaining({
                payment_method_types: ["pix"],
                payment_method_options: {
                    pix: { expires_at: 1796818200 },
                },
            }),
            { idempotencyKey: "payment-1" },
        );
    });

    it("ignores an expiration for a card", async () => {
        const { gateway, paymentIntents } = buildContext();

        await gateway.createIntent({
            ...PAYMENT,
            expiresAt: new Date("2026-12-09T12:10:00.000Z"),
        });

        expect(paymentIntents.create.mock.calls[0][0]).not.toHaveProperty(
            "payment_method_options",
        );
    });

    it("creates the client only once", async () => {
        const { gateway, createClient } = buildContext();

        await gateway.retrieveIntent("pi_1");
        await gateway.retrieveIntent("pi_1");

        expect(createClient).toHaveBeenCalledTimes(1);
        expect(createClient).toHaveBeenCalledWith(SECRET_KEY);
    });

    it.each([
        ["missing", ""],
        ["from production", "sk_live_fake"],
    ])("refuses a key that is %s", async (_label, secretKey) => {
        const { gateway, createClient } = buildContext({ secretKey });

        await expect(gateway.createIntent(PAYMENT)).rejects.toBeInstanceOf(
            ServiceUnavailableError,
        );

        expect(createClient).not.toHaveBeenCalled();
    });

    it.each([
        ["StripeInvalidRequestError", PaymentRefusedError],
        ["StripeCardError", PaymentRefusedError],
        ["StripeConnectionError", ServiceUnavailableError],
        ["StripeAuthenticationError", ServiceUnavailableError],
    ])("translates %s without leaking its message", async (type, expected) => {
        const { gateway, paymentIntents, logger } = buildContext();
        paymentIntents.create.mockRejectedValue(
            buildStripeError(type, "some_code"),
        );

        const error = await gateway
            .createIntent(PAYMENT)
            .catch((reason) => reason);

        expect(error).toBeInstanceOf(expected);
        expect(error.message).not.toContain(SECRET_KEY);
        expect(logger.error).toHaveBeenCalledWith(
            "Payment provider request failed",
            { operation: "create", errorType: type, errorCode: "some_code" },
        );
    });

    it("treats an unknown failure as unavailable", async () => {
        const { gateway, paymentIntents, logger } = buildContext();
        paymentIntents.retrieve.mockRejectedValue(undefined);

        await expect(gateway.retrieveIntent("pi_1")).rejects.toBeInstanceOf(
            ServiceUnavailableError,
        );

        expect(logger.error).toHaveBeenCalledWith(
            "Payment provider request failed",
            { operation: "retrieve", errorType: "unknown", errorCode: null },
        );
    });

    it("cancels an intent", async () => {
        const { gateway, paymentIntents } = buildContext();

        await expect(gateway.cancelIntent("pi_1")).resolves.toMatchObject({
            status: "canceled",
        });

        expect(paymentIntents.cancel).toHaveBeenCalledWith("pi_1");
    });

    it("returns the current state of an intent that cannot be cancelled", async () => {
        const { gateway, paymentIntents } = buildContext();
        paymentIntents.cancel.mockRejectedValue(
            buildStripeError("StripeInvalidRequestError"),
        );
        paymentIntents.retrieve.mockResolvedValue({
            ...INTENT,
            status: "succeeded",
        });

        await expect(gateway.cancelIntent("pi_1")).resolves.toMatchObject({
            status: "succeeded",
        });
    });

    it("does not hide that Stripe is down while cancelling", async () => {
        const { gateway, paymentIntents } = buildContext();
        paymentIntents.cancel.mockRejectedValue(
            buildStripeError("StripeConnectionError"),
        );

        await expect(gateway.cancelIntent("pi_1")).rejects.toBeInstanceOf(
            ServiceUnavailableError,
        );

        expect(paymentIntents.retrieve).not.toHaveBeenCalled();
    });

    it("refunds an amount in cents keyed by the refund id", async () => {
        const { gateway, refunds } = buildContext();

        await expect(
            gateway.refundPayment({
                refundId: "refund-1",
                intentId: "pi_1",
                amount: "1100.00",
            }),
        ).resolves.toEqual({ id: "re_1", status: "succeeded" });

        expect(refunds.list).toHaveBeenCalledWith({
            payment_intent: "pi_1",
            limit: 100,
        });
        expect(refunds.create).toHaveBeenCalledWith(
            {
                payment_intent: "pi_1",
                amount: 110000,
                metadata: { refundId: "refund-1" },
            },
            { idempotencyKey: "refund-refund-1" },
        );
    });

    it("returns the refund Stripe already has for the refund id", async () => {
        const { gateway, refunds } = buildContext();
        refunds.list.mockResolvedValue({
            data: [
                { id: "re_other", status: "succeeded", metadata: {} },
                {
                    id: "re_9",
                    status: "pending",
                    metadata: { refundId: "refund-1" },
                },
            ],
        });

        await expect(
            gateway.refundPayment({
                refundId: "refund-1",
                intentId: "pi_1",
                amount: "1100.00",
            }),
        ).resolves.toEqual({ id: "re_9", status: "pending" });

        expect(refunds.create).not.toHaveBeenCalled();
    });

    it.each([
        ["StripeInvalidRequestError", PaymentRefusedError],
        ["StripeConnectionError", ServiceUnavailableError],
    ])("translates %s on a refund", async (type, expected) => {
        const { gateway, refunds, logger } = buildContext();
        refunds.create.mockRejectedValue(buildStripeError(type, "some_code"));

        await expect(
            gateway.refundPayment({
                refundId: "refund-1",
                intentId: "pi_1",
                amount: "1100.00",
            }),
        ).rejects.toBeInstanceOf(expected);

        expect(logger.error).toHaveBeenCalledWith(
            "Payment provider request failed",
            { operation: "refund", errorType: type, errorCode: "some_code" },
        );
    });

    it("configures the SDK with a timeout and retries", async () => {
        const gateway = createStripeGateway({
            getConfig: () => ({ secretKey: SECRET_KEY }),
        });

        await gateway.retrieveIntent("pi_1");

        expect(StripeSdk).toHaveBeenCalledWith(SECRET_KEY, {
            timeout: 10000,
            maxNetworkRetries: 2,
        });
    });
});
