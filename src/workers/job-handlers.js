import { createEmailHandler } from "./handlers/email-handler.js";
import { createReservationExpirationHandler } from "./handlers/reservation-expiration-handler.js";
import { createAnalyticsAggregationHandler } from "./handlers/analytics-aggregation-handler.js";

export const jobHandlers = Object.freeze([
    createReservationExpirationHandler(),
    createEmailHandler(),
    createAnalyticsAggregationHandler(),
]);
