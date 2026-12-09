import { describe, expect, it, vi } from "vitest";
import {
    ServiceUnavailableError,
    ValidationError,
} from "../../../src/lib/errors.js";
import { createStripeGateway } from "../../../src/modules/payments/stripe-gateway.js";
import {
    buildStripeEvent,
    FAKE_STRIPE_KEY,
    FAKE_WEBHOOK_SECRET,
    signStripeEvent,
} from "../../helpers/stripe-webhook.js";

function buildGateway(config = {}) {
    const logger = { error: vi.fn(), warn: vi.fn() };
    const gateway = createStripeGateway({
        getConfig: () => ({
            secretKey: FAKE_STRIPE_KEY,
            webhookSecret: FAKE_WEBHOOK_SECRET,
            ...config,
        }),
        logger,
    });
    return { gateway, logger };
}

describe("stripeGateway.parseWebhookEvent", () => {
    it("returns a summary without the client secret nor the payer", () => {
        const { gateway } = buildGateway();
        const { rawBody, signature } = signStripeEvent(
            buildStripeEvent({
                type: "payment_intent.payment_failed",
                intent: {
                    status: "requires_payment_method",
                    last_payment_error: {
                        code: "card_declined",
                        payment_method: {
                            billing_details: { name: "Pessoa Pagadora" },
                        },
                    },
                },
            }),
        );

        const event = gateway.parseWebhookEvent(rawBody, signature);

        expect(event).toEqual({
            id: "evt_1",
            type: "payment_intent.payment_failed",
            intentId: "pi_1",
            payload: {
                id: "evt_1",
                type: "payment_intent.payment_failed",
                created: 1796817600,
                livemode: false,
                object: {
                    id: "pi_1",
                    status: "requires_payment_method",
                    amount: 110000,
                    currency: "brl",
                    metadata: { paymentId: "payment-1" },
                    errorCode: "card_declined",
                },
            },
        });
    });

    it("accepts an event whose object is not a payment", () => {
        const { gateway } = buildGateway();
        const event = buildStripeEvent({ type: "balance.available" });
        event.data.object = { object: "balance" };
        const { rawBody, signature } = signStripeEvent(event);

        expect(gateway.parseWebhookEvent(rawBody, signature)).toMatchObject({
            type: "balance.available",
            payload: { object: { status: null, amount: null, metadata: {} } },
        });
    });

    it.each([
        ["missing", ({ rawBody }) => [rawBody, null]],
        ["malformed", ({ rawBody }) => [rawBody, "t=1,v1=abc"]],
        [
            "of another body",
            ({ rawBody, signature }) => [`${rawBody} `, signature],
        ],
        [
            "made with another secret",
            ({ rawBody }) => [
                rawBody,
                signStripeEvent(buildStripeEvent(), "whsec_other").signature,
            ],
        ],
    ])("refuses a signature that is %s", (_label, buildArguments) => {
        const { gateway, logger } = buildGateway();
        const input = buildArguments(signStripeEvent(buildStripeEvent()));

        expect(() => gateway.parseWebhookEvent(...input)).toThrow(
            ValidationError,
        );

        expect(logger.warn).toHaveBeenCalledWith("Payment webhook refused", {
            errorType: "StripeSignatureVerificationError",
        });
    });

    it.each([
        ["webhook secret", { webhookSecret: "" }],
        ["test mode key", { secretKey: "" }],
    ])("is unavailable without the %s", (_label, config) => {
        const { gateway } = buildGateway(config);
        const { rawBody, signature } = signStripeEvent(buildStripeEvent());

        expect(() => gateway.parseWebhookEvent(rawBody, signature)).toThrow(
            ServiceUnavailableError,
        );
    });
});
