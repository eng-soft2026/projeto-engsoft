import { createEmailHandler } from "./handlers/email-handler.js";
import { createReservationExpirationHandler } from "./handlers/reservation-expiration-handler.js";
import { createAnalyticsAggregationHandler } from "./handlers/analytics-aggregation-handler.js";
import { createNotificationDispatchHandler } from "./handlers/notification-dispatch-handler.js";
import { createCheckInReminderHandler } from "./handlers/checkin-reminder-handler.js";
import { createMediaCleanupHandler } from "./handlers/media-cleanup-handler.js";
import { createRefundHandler } from "./handlers/refund-handler.js";

export const jobHandlers = Object.freeze([
    createReservationExpirationHandler(),
    createEmailHandler(),
    createAnalyticsAggregationHandler(),
    createNotificationDispatchHandler(),
    createCheckInReminderHandler(),
    createMediaCleanupHandler(),
    createRefundHandler(),
]);
