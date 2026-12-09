import { STRIPE_WEBHOOK_EVENT_STATUSES } from "../constants/payment.js";
import { getPrisma } from "../lib/prisma.js";

export function createStripeWebhookEventRepository(getClient = getPrisma) {
    return Object.freeze({
        createProcessed(
            { stripeEventId, type, payload, processedAt },
            client = getClient(),
        ) {
            return client.stripeWebhookEvent.create({
                data: {
                    stripeEventId,
                    type,
                    payload,
                    processedAt,
                    status: STRIPE_WEBHOOK_EVENT_STATUSES.PROCESSED,
                },
                select: { id: true },
            });
        },
    });
}

export const stripeWebhookEventRepository =
    createStripeWebhookEventRepository();
