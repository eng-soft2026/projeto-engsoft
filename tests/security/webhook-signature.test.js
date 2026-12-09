import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { jsonError } from "../../src/lib/route-response.js";
import { createStripeGateway } from "../../src/modules/payments/stripe-gateway.js";
import { createPaymentWebhookService } from "../../src/services/payment-webhook-service.js";
import {
    FAKE_STRIPE_KEY,
    FAKE_WEBHOOK_SECRET,
    buildStripeEvent,
    signStripeEvent,
} from "../helpers/stripe-webhook.js";

const STALE_TIMESTAMP_SECONDS = 1_000_000_000;

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function signWithTimestamp(rawBody, timestamp) {
    return new Stripe(FAKE_STRIPE_KEY).webhooks.generateTestHeaderString({
        payload: rawBody,
        secret: FAKE_WEBHOOK_SECRET,
        timestamp,
    });
}

function buildInvalidDeliveries() {
    const event = buildStripeEvent();
    const { rawBody, signature } = signStripeEvent(event);
    const tamperedBody = rawBody.replace("110000", "1");
    const foreign = signStripeEvent(event, "whsec_outro");
    return [
        ["a tampered body", tamperedBody, signature],
        ["a signature from another secret", foreign.rawBody, foreign.signature],
        ["no signature", rawBody, null],
        ["a malformed signature", rawBody, "assinatura-falsa"],
        [
            "a replay outside the tolerance",
            rawBody,
            signWithTimestamp(rawBody, STALE_TIMESTAMP_SECONDS),
        ],
    ];
}

describe("payment webhook refuses unsigned deliveries", () => {
    let transactionRunner;
    let stripeWebhookEventRepository;
    let paymentRepository;
    let service;

    beforeEach(() => {
        transactionRunner = { run: vi.fn() };
        stripeWebhookEventRepository = { createProcessed: vi.fn() };
        paymentRepository = { findByIntentId: vi.fn() };
        service = createPaymentWebhookService({
            stripeGateway: createStripeGateway({
                getConfig: () => ({
                    secretKey: FAKE_STRIPE_KEY,
                    webhookSecret: FAKE_WEBHOOK_SECRET,
                }),
                logger: createFakeLogger(),
            }),
            stripeWebhookEventRepository,
            paymentRepository,
            transactionRunner,
            logger: createFakeLogger(),
        });
    });

    it.each(buildInvalidDeliveries())(
        "answers 400 for %s without touching the database",
        async (_label, rawBody, signature) => {
            const error = await service
                .processWebhook(rawBody, signature)
                .catch((caught) => caught);

            expect(error).toMatchObject({
                code: ERROR_CODES.VALIDATION_ERROR,
            });
            expect(jsonError(error).status).toBe(400);
            expect(transactionRunner.run).not.toHaveBeenCalled();
            expect(
                stripeWebhookEventRepository.createProcessed,
            ).not.toHaveBeenCalled();
            expect(paymentRepository.findByIntentId).not.toHaveBeenCalled();
        },
    );
});
