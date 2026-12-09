import { JOB_TYPES } from "../modules/jobs/job-queues.js";
import { reservationExpirationService } from "../services/reservation-expiration-service.js";
import { analyticsAggregationService } from "../services/analytics-aggregation-service.js";

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const jobSchedules = Object.freeze([
    Object.freeze({
        type: JOB_TYPES.RESERVATION_EXPIRATION,
        intervalMs: MS_PER_MINUTE,
        shouldPublish: () =>
            reservationExpirationService.hasOverdueReservations(),
    }),
    Object.freeze({
        type: JOB_TYPES.ANALYTICS_AGGREGATE,
        intervalMs: MS_PER_DAY,
        shouldPublish: () =>
            analyticsAggregationService.shouldAggregatePreviousDay(),
    }),
]);
