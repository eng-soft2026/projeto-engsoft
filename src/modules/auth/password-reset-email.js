import { EMAIL_TEMPLATES } from "../../constants/email.js";
import { emailQueue as defaultEmailQueue } from "../notifications/email-queue.js";

export function createPasswordResetEmailPublisher({
    emailQueue = defaultEmailQueue,
} = {}) {
    return Object.freeze({
        async publish({ userId, token, expiresAt }) {
            await emailQueue.enqueue({
                userId,
                template: EMAIL_TEMPLATES.PASSWORD_RESET,
                data: { token, expiresAt: expiresAt.toISOString() },
            });
        },
    });
}

export const passwordResetEmailPublisher = createPasswordResetEmailPublisher();
