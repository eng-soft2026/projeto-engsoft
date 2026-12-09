import { JOB_TYPES } from "../modules/jobs/job-queues.js";
import { reservationExpirationService } from "../services/reservation-expiration-service.js";

const MS_PER_MINUTE = 60 * 1000;

export const jobSchedules = Object.freeze([
    Object.freeze({
        type: JOB_TYPES.RESERVATION_EXPIRATION,
        intervalMs: MS_PER_MINUTE,
        shouldPublish: () =>
            reservationExpirationService.hasOverdueReservations(),
    }),
]);
