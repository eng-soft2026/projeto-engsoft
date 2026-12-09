import { hotelEventPayloadSchema } from "../../modules/hotels/hotel-events.js";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { notificationDispatchService as defaultNotificationDispatchService } from "../../services/notification-dispatch-service.js";

export function createNotificationDispatchHandler({
    notificationDispatchService = defaultNotificationDispatchService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.NOTIFICATIONS_DISPATCH,
        payloadSchema: hotelEventPayloadSchema,
        async handle(payload, { jobId }) {
            await notificationDispatchService.dispatchHotelEvent(payload, {
                jobId,
            });
        },
    });
}
