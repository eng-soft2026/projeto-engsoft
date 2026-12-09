import { z } from "zod";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { checkInReminderService as defaultCheckInReminderService } from "../../services/checkin-reminder-service.js";

export function createCheckInReminderHandler({
    checkInReminderService = defaultCheckInReminderService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.CHECKIN_REMINDER,
        payloadSchema: z.object({}).strict(),
        async handle() {
            await checkInReminderService.sendDueReminders();
        },
    });
}
