import { z } from "zod";
import { hotelEventPayloadSchema } from "../../modules/hotels/hotel-events.js";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { refundEventPayloadSchema } from "../../modules/payments/refund-events.js";
import { reservationEventPayloadSchema } from "../../modules/reservations/reservation-events.js";
import { reviewEventPayloadSchema } from "../../modules/reviews/review-events.js";
import { notificationDispatchService as defaultNotificationDispatchService } from "../../services/notification-dispatch-service.js";

export const notificationEventPayloadSchema = z.union([
    hotelEventPayloadSchema,
    reservationEventPayloadSchema,
    reviewEventPayloadSchema,
    refundEventPayloadSchema,
]);

export function createNotificationDispatchHandler({
    notificationDispatchService = defaultNotificationDispatchService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.NOTIFICATIONS_DISPATCH,
        payloadSchema: notificationEventPayloadSchema,
        async handle(payload, { jobId }) {
            await notificationDispatchService.dispatchEvent(payload, {
                jobId,
            });
        },
    });
}
