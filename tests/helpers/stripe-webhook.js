import Stripe from "stripe";

export const FAKE_STRIPE_KEY = "sk_test_fake";

export const FAKE_WEBHOOK_SECRET = "whsec_test";

export function buildStripeEvent({
    id = "evt_1",
    type = "payment_intent.succeeded",
    intent = {},
} = {}) {
    return {
        id,
        object: "event",
        type,
        created: 1796817600,
        livemode: false,
        data: {
            object: {
                id: "pi_1",
                object: "payment_intent",
                status: "succeeded",
                amount: 110000,
                currency: "brl",
                client_secret: "segredo-do-cliente",
                metadata: { paymentId: "payment-1" },
                ...intent,
            },
        },
    };
}

export function signStripeEvent(event, secret = FAKE_WEBHOOK_SECRET) {
    const rawBody = JSON.stringify(event);
    const signature = new Stripe(
        FAKE_STRIPE_KEY,
    ).webhooks.generateTestHeaderString({ payload: rawBody, secret });
    return { rawBody, signature };
}
