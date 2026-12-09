import {
    EMAIL_DELIVERY_STATUSES,
    EMAIL_LAST_ERROR_MAX_LENGTH,
} from "../constants/email.js";
import { JOB_MAX_ATTEMPTS } from "../modules/jobs/job-queues.js";
import { PermanentJobError } from "../modules/jobs/permanent-job-error.js";
import { smtpTransport as defaultTransport } from "../modules/notifications/smtp-transport.js";
import {
    renderEmailTemplate,
    resolveEmailExpiresAt,
} from "../modules/notifications/templates/index.js";
import { emailDeliveryRepository as defaultEmailDeliveryRepository } from "../repositories/email-delivery-repository.js";
import { userRepository as defaultUserRepository } from "../repositories/user-repository.js";

function describeFailure(error) {
    return `${error.name}: ${error.message}`.slice(
        0,
        EMAIL_LAST_ERROR_MAX_LENGTH,
    );
}

function resolveFailureStatus(error, attempt) {
    const isFinal =
        error instanceof PermanentJobError || attempt >= JOB_MAX_ATTEMPTS;
    return isFinal
        ? EMAIL_DELIVERY_STATUSES.FAILED
        : EMAIL_DELIVERY_STATUSES.PENDING;
}

export function createEmailService({
    emailDeliveryRepository = defaultEmailDeliveryRepository,
    userRepository = defaultUserRepository,
    transport = defaultTransport,
    renderTemplate = renderEmailTemplate,
    clock = () => new Date(),
} = {}) {
    async function findRecipient(userId) {
        const user = await userRepository.findById(userId);
        if (!user) {
            throw new PermanentJobError("Recipient user not found");
        }
        return user;
    }

    function assertNotExpired({ template, data }) {
        const expiresAt = resolveEmailExpiresAt(template, data);
        if (expiresAt && expiresAt <= clock()) {
            throw new PermanentJobError(
                "E-mail content expired before sending",
            );
        }
    }

    async function send(email, user, message) {
        assertNotExpired(email);
        await transport.send({
            recipientName: user.name,
            recipient: user.email,
            ...message,
        });
    }

    async function deliver(email, { jobId, attempt }) {
        const delivery = await emailDeliveryRepository.findState(jobId);
        if (delivery?.status === EMAIL_DELIVERY_STATUSES.SENT) {
            return;
        }
        const user = await findRecipient(email.userId);
        const message = renderTemplate(email.template, email.data, {
            recipientName: user.name,
        });
        await emailDeliveryRepository.startAttempt({
            id: jobId,
            userId: user.id,
            notificationId: email.notificationId,
            recipient: user.email,
            subject: message.subject,
            attemptCount: attempt,
        });
        try {
            await send(email, user, message);
        } catch (error) {
            await emailDeliveryRepository.recordFailure(jobId, {
                status: resolveFailureStatus(error, attempt),
                lastError: describeFailure(error),
            });
            throw error;
        }
        await emailDeliveryRepository.markSent(jobId, clock());
    }

    return Object.freeze({ deliver });
}

export const emailService = createEmailService();
