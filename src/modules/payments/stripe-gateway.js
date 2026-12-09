import Stripe from "stripe";
import { getStripeConfig, isStripeTestKey } from "../../config/stripe.js";
import { PAYMENT_METHODS } from "../../constants/payment.js";
import { ServiceUnavailableError } from "../../lib/errors.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { toCents } from "../../utils/money.js";

const CURRENCY = "brl";
const REQUEST_TIMEOUT_MS = 10 * 1000;
const MAX_NETWORK_RETRIES = 2;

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

    async function callStripe(operation, request) {
        const stripe = requireClient();
        try {
            return toIntent(await request(stripe.paymentIntents));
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

    function retrieveIntent(intentId) {
        return callStripe("retrieve", (intents) => intents.retrieve(intentId));
    }

    return Object.freeze({
        createIntent({ paymentId, reservationId, method, amount }) {
            return callStripe("create", (intents) =>
                intents.create(
                    {
                        amount: toCents(amount),
                        currency: CURRENCY,
                        payment_method_types: [PAYMENT_METHOD_TYPES[method]],
                        metadata: { paymentId, reservationId },
                    },
                    { idempotencyKey: paymentId },
                ),
            );
        },

        retrieveIntent,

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
