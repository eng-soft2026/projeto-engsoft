import { JOB_TYPES } from "../modules/jobs/job-queues.js";
import { reservationExpirationService } from "../services/reservation-expiration-service.js";
import { analyticsAggregationService } from "../services/analytics-aggregation-service.js";
import { checkInReminderService } from "../services/checkin-reminder-service.js";
import { mediaCleanupService } from "../services/media-cleanup-service.js";
import { refundService } from "../services/refund-service.js";

const MS_PER_MINUTE = 60 * 1000;
const CHECKIN_REMINDER_INTERVAL_MINUTES = 15;
const REFUND_DISPATCH_INTERVAL_MINUTES = 5;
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
    Object.freeze({
        type: JOB_TYPES.CHECKIN_REMINDER,
        intervalMs: CHECKIN_REMINDER_INTERVAL_MINUTES * MS_PER_MINUTE,
        shouldPublish: () => checkInReminderService.hasPendingReminders(),
    }),
    Object.freeze({
        type: JOB_TYPES.MEDIA_CLEANUP,
        intervalMs: MS_PER_DAY,
        shouldPublish: async () => mediaCleanupService.isEnabled(),
    }),
    Object.freeze({
        type: JOB_TYPES.REFUND_PROCESS,
        intervalMs: REFUND_DISPATCH_INTERVAL_MINUTES * MS_PER_MINUTE,
        shouldPublish: () => refundService.hasStaleRequestedRefunds(),
    }),
]);
