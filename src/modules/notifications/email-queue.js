import { z } from "zod";
import { jobPublisher as defaultJobPublisher } from "../jobs/job-publisher.js";
import { JOB_TYPES } from "../jobs/job-queues.js";
import { emailTemplates } from "./templates/index.js";

export const EMAIL_SENSITIVE_FIELDS = Object.freeze(["data.token"]);

function createTemplatePayloadSchema([template, { dataSchema }]) {
    return z
        .object({
            userId: z.uuid(),
            template: z.literal(template),
            data: dataSchema,
            notificationId: z.uuid().optional(),
        })
        .strict();
}

export const emailJobPayloadSchema = z.discriminatedUnion(
    "template",
    Object.entries(emailTemplates).map(createTemplatePayloadSchema),
);

export function createEmailQueue({ jobPublisher = defaultJobPublisher } = {}) {
    return Object.freeze({
        async enqueue(email, { jobId } = {}) {
            const payload = emailJobPayloadSchema.parse(email);
            await jobPublisher.publish(JOB_TYPES.EMAIL_SEND, payload, {
                jobId,
            });
        },
    });
}

export const emailQueue = createEmailQueue();
