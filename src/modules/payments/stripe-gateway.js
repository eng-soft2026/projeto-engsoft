import Stripe from "stripe";
import { getStripeConfig, isStripeTestKey } from "../../config/stripe.js";
import { PAYMENT_METHODS } from "../../constants/payment.js";
import { ServiceUnavailableError, ValidationError } from "../../lib/errors.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { toCents } from "../../utils/money.js";

const CURRENCY = "brl";
const REQUEST_TIMEOUT_MS = 10 * 1000;
const MAX_NETWORK_RETRIES = 2;
const MS_PER_SECOND = 1000;

const REFUSED_ERROR_TYPES = ["StripeInvalidRequestError", "StripeCardError"];

const PAYMENT_METHOD_TYPES = Object.freeze({
    [PAYMENT_METHODS.CREDIT_CARD]: "card",
    [PAYMENT_METHODS.DEBIT_CARD]: "card",
    [PAYMENT_METHODS.PIX]: "pix",
});

export const PAYMENT_INTENT_STATUSES = Object.freeze({
    CANCELED: "canceled",
    PROCESSING: "processing",
    SUCCEEDED: "succeeded",
});

export const STRIPE_REFUND_STATUSES = Object.freeze({
    SUCCEEDED: "succeeded",
    PENDING: "pending",
    REQUIRES_ACTION: "requires_action",
    FAILED: "failed",
    CANCELED: "canceled",
});

const REFUND_LIST_LIMIT = 100;

export const PAYMENT_WEBHOOK_TYPES = Object.freeze({
    SUCCEEDED: "payment_intent.succeeded",
    FAILED: "payment_intent.payment_failed",
});

export class PaymentRefusedError extends Error {
    constructor() {
        super("Stripe refused the request");
        this.name = "PaymentRefusedError";
    }
}

function createStripeClient(secretKey) {
    return new Stripe(secretKey, {
        timeout: REQUEST_TIMEOUT_MS,
        maxNetworkRetries: MAX_NETWORK_RETRIES,
    });
}

function toIntent(intent) {
    return Object.freeze({
        id: intent.id,
        status: intent.status,
        clientSecret: intent.client_secret,
    });
}

function toRefund(refund) {
    return Object.freeze({ id: refund.id, status: refund.status });
}

function buildRefundIdempotencyKey(refundId) {
    return `refund-${refundId}`;
}

function toWebhookEvent({ id, type, created, livemode, data }) {
    const { object } = data;
    return Object.freeze({
        id,
        type,
        intentId: object.id,
        payload: {
            id,
            type,
            created,
            livemode,
            object: {
                id: object.id,
                status: object.status ?? null,
                amount: object.amount ?? null,
                currency: object.currency ?? null,
                metadata: object.metadata ?? {},
                errorCode: object.last_payment_error?.code ?? null,
            },
        },
    });
}

function toUnixSeconds(date) {
    return Math.floor(date.getTime() / MS_PER_SECOND);
}

function buildMethodOptions(method, expiresAt) {
    if (method !== PAYMENT_METHODS.PIX || !expiresAt) {
        return {};
    }
    return {
        payment_method_options: {
            pix: { expires_at: toUnixSeconds(expiresAt) },
        },
    };
}

function createUnavailableError() {
    return new ServiceUnavailableError(
        "O pagamento está indisponível no momento. Tente novamente em instantes.",
    );
}

export function createStripeGateway({
    getConfig = getStripeConfig,
    createClient = createStripeClient,
    logger = defaultLogger,
} = {}) {
    let client = null;

    function requireClient() {
        const { secretKey } = getConfig();
        if (!isStripeTestKey(secretKey)) {
            logger.error("Payment provider needs a test mode key");
            throw createUnavailableError();
        }
        client ??= createClient(secretKey);
        return client;
    }

    async function requestStripe(operation, request) {
        const stripe = requireClient();
        try {
            return await request(stripe);
        } catch (error) {
            logger.error("Payment provider request failed", {
                operation,
                errorType: error?.type ?? "unknown",
                errorCode: error?.code ?? null,
            });
            throw REFUSED_ERROR_TYPES.includes(error?.type)
                ? new PaymentRefusedError()
                : createUnavailableError();
        }
    }

    async function callStripe(operation, request) {
        return toIntent(
            await requestStripe(operation, (stripe) =>
                request(stripe.paymentIntents),
            ),
        );
    }

    async function findRefund(refunds, intentId, refundId) {
        const { data } = await refunds.list({
            payment_intent: intentId,
            limit: REFUND_LIST_LIMIT,
        });
        return data.find(({ metadata }) => metadata?.refundId === refundId);
    }

    function retrieveIntent(intentId) {
        return callStripe("retrieve", (intents) => intents.retrieve(intentId));
    }

    function constructEvent(rawBody, signature) {
        const { webhookSecret } = getConfig();
        if (!webhookSecret) {
            logger.error("Payment webhook secret is missing");
            throw createUnavailableError();
        }
        const stripe = requireClient();
        try {
            return stripe.webhooks.constructEvent(
                rawBody,
                signature ?? "",
                webhookSecret,
            );
        } catch (error) {
            logger.warn("Payment webhook refused", {
                errorType: error?.type ?? "unknown",
            });
            throw new ValidationError("A assinatura do webhook é inválida.");
        }
    }

    return Object.freeze({
        parseWebhookEvent(rawBody, signature) {
            return toWebhookEvent(constructEvent(rawBody, signature));
        },

        createIntent({
            paymentId,
            reservationId,
            method,
            amount,
            expiresAt = null,
        }) {
            return callStripe("create", (intents) =>
                intents.create(
                    {
                        amount: toCents(amount),
                        currency: CURRENCY,
                        payment_method_types: [PAYMENT_METHOD_TYPES[method]],
                        ...buildMethodOptions(method, expiresAt),
                        metadata: { paymentId, reservationId },
                    },
                    { idempotencyKey: paymentId },
                ),
            );
        },

        retrieveIntent,

        async refundPayment({ refundId, intentId, amount }) {
            const refund = await requestStripe(
                "refund",
                async ({ refunds }) => {
                    const existing = await findRefund(
                        refunds,
                        intentId,
                        refundId,
                    );
                    return (
                        existing ??
                        refunds.create(
                            {
                                payment_intent: intentId,
                                amount: toCents(amount),
                                metadata: { refundId },
                            },
                            {
                                idempotencyKey:
                                    buildRefundIdempotencyKey(refundId),
                            },
                        )
                    );
                },
            );
            return toRefund(refund);
        },

        async cancelIntent(intentId) {
            try {
                return await callStripe("cancel", (intents) =>
                    intents.cancel(intentId),
                );
            } catch (error) {
                if (error instanceof PaymentRefusedError) {
                    return retrieveIntent(intentId);
                }
                throw error;
            }
        },
    });
}

export const stripeGateway = createStripeGateway();
