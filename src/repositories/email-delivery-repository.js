import { EMAIL_DELIVERY_STATUSES } from "../constants/email.js";
import { getPrisma } from "../lib/prisma.js";

const DELIVERY_STATE_FIELDS = { id: true, status: true, attemptCount: true };

export function createEmailDeliveryRepository(getClient = getPrisma) {
    return Object.freeze({
        findState(id, client = getClient()) {
            return client.emailDelivery.findUnique({
                where: { id },
                select: DELIVERY_STATE_FIELDS,
            });
        },

        startAttempt(
            {
                id,
                userId,
                notificationId = null,
                recipient,
                subject,
                attemptCount,
            },
            client = getClient(),
        ) {
            const attempt = {
                recipient,
                subject,
                attemptCount,
                status: EMAIL_DELIVERY_STATUSES.PENDING,
            };
            return client.emailDelivery.upsert({
                where: { id },
                create: { id, userId, notificationId, ...attempt },
                update: attempt,
                select: DELIVERY_STATE_FIELDS,
            });
        },

        markSent(id, sentAt, client = getClient()) {
            return client.emailDelivery.update({
                where: { id },
                data: {
                    status: EMAIL_DELIVERY_STATUSES.SENT,
                    sentAt,
                    lastError: null,
                },
                select: DELIVERY_STATE_FIELDS,
            });
        },

        recordFailure(id, { status, lastError }, client = getClient()) {
            return client.emailDelivery.update({
                where: { id },
                data: { status, lastError },
                select: DELIVERY_STATE_FIELDS,
            });
        },
    });
}

export const emailDeliveryRepository = createEmailDeliveryRepository();
