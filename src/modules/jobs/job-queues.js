export const JOB_EXCHANGE = "app.events";

export const JOB_EXCHANGE_TYPE = "direct";

export const JOB_TYPES = Object.freeze({
    EMAIL_SEND: "email.send",
    NOTIFICATIONS_DISPATCH: "notifications.dispatch",
    REFUND_PROCESS: "refund.process",
    RESERVATION_EXPIRATION: "reservation.expiration",
    CHECKIN_REMINDER: "checkin.reminder",
    ANALYTICS_AGGREGATE: "analytics.aggregate",
    MEDIA_CLEANUP: "media.cleanup",
});

export const JOB_QUEUE_NAMES = Object.freeze(Object.values(JOB_TYPES));

export const JOB_MAX_ATTEMPTS = 3;

export const JOB_RETRY_DELAY_MS = 30 * 60 * 1000;

export function buildRetryQueueName(queue) {
    return `${queue}.retry`;
}

export function buildDeadLetterQueueName(queue) {
    return `${queue}.dlq`;
}
