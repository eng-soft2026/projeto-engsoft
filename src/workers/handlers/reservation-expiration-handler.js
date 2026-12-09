import { z } from "zod";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { reservationExpirationService as defaultReservationExpirationService } from "../../services/reservation-expiration-service.js";

export function createReservationExpirationHandler({
    reservationExpirationService = defaultReservationExpirationService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.RESERVATION_EXPIRATION,
        payloadSchema: z.object({}).strict(),
        async handle() {
            await reservationExpirationService.expireOverdueReservations();
        },
    });
}
