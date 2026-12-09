import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import {
    EMAIL_SENSITIVE_FIELDS,
    emailJobPayloadSchema,
} from "../../modules/notifications/email-queue.js";
import { emailService as defaultEmailService } from "../../services/email-service.js";

export function createEmailHandler({
    emailService = defaultEmailService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.EMAIL_SEND,
        payloadSchema: emailJobPayloadSchema,
        sensitiveFields: EMAIL_SENSITIVE_FIELDS,
        async handle(payload, { jobId, attempt }) {
            await emailService.deliver(payload, { jobId, attempt });
        },
    });
}
