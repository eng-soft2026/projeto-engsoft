import { REFUND_STATUSES } from "../constants/payment.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { jobPublisher as defaultJobPublisher } from "../modules/jobs/job-publisher.js";
import { JOB_MAX_ATTEMPTS, JOB_TYPES } from "../modules/jobs/job-queues.js";
import { PermanentJobError } from "../modules/jobs/permanent-job-error.js";
import { assignRoomRefunds } from "../modules/payments/payment-rules.js";
import {
    buildRefundUpdatedEvent,
    refundEventPublisher as defaultRefundEventPublisher,
} from "../modules/payments/refund-events.js";
import {
    PaymentRefusedError,
    STRIPE_REFUND_STATUSES,
    stripeGateway as defaultStripeGateway,
} from "../modules/payments/stripe-gateway.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";
import { refundRepository as defaultRefundRepository } from "../repositories/refund-repository.js";

const MS_PER_MINUTE = 60 * 1000;

export const REFUND_DISPATCH_GRACE_MS = 5 * MS_PER_MINUTE;

export const REFUND_DISPATCH_BATCH_SIZE = 100;

export const REFUND_OUTCOMES = Object.freeze({
    COMPLETED: "COMPLETED",
    ALREADY_COMPLETED: "ALREADY_COMPLETED",
});

const FAILED_STRIPE_REFUND_STATUSES = [
    STRIPE_REFUND_STATUSES.FAILED,
    STRIPE_REFUND_STATUSES.CANCELED,
];

class RefundNotSettledError extends Error {
    constructor(status) {
        super(`Stripe refund is ${status}`);
        this.name = "RefundNotSettledError";
    }
}

export const noopRefundService = Object.freeze({
    async requestRoomRefunds() {
        return [];
    },
    async dispatchRefunds() {},
});

export function createRefundService({
    paymentRepository = defaultPaymentRepository,
    refundRepository = defaultRefundRepository,
    stripeGateway = defaultStripeGateway,
    jobPublisher = defaultJobPublisher,
    refundEvents = defaultRefundEventPublisher,
    clock = () => new Date(),
    logger = defaultLogger,
} = {}) {
    async function requestRoomRefunds(reservationId, rooms, client) {
        if (rooms.length === 0) {
            return [];
        }
        const paidPayments = await paymentRepository.listPaidWithRoomRefunds(
            reservationId,
            rooms.map(({ reservationRoomId }) => reservationRoomId),
            client,
        );
        const refunds = assignRoomRefunds(paidPayments, rooms);
        if (refunds.length < rooms.length) {
            logger.warn("Refund without a paid payment skipped", {
                reservationId,
                skippedCount: rooms.length - refunds.length,
            });
        }
        return refundRepository.createRequested(refunds, client);
    }

    async function publishRefundJobs(refundIds) {
        for (const refundId of refundIds) {
            await jobPublisher.publish(
                JOB_TYPES.REFUND_PROCESS,
                { refundId },
                { jobId: refundId },
            );
        }
    }

    async function dispatchRefunds(refundIds = []) {
        try {
            await publishRefundJobs(refundIds);
        } catch (error) {
            logger.error("Failed to publish refund jobs", {
                refundCount: refundIds.length,
                error: serializeError(error),
            });
        }
    }

    function findStaleRequestedIds(take) {
        return refundRepository.listRequestedIds({
            createdBefore: new Date(
                clock().getTime() - REFUND_DISPATCH_GRACE_MS,
            ),
            take,
        });
    }

    async function hasStaleRequestedRefunds() {
        return (await findStaleRequestedIds(1)).length > 0;
    }

    async function dispatchStaleRefunds() {
        const refundIds = await findStaleRequestedIds(
            REFUND_DISPATCH_BATCH_SIZE,
        );
        await publishRefundJobs(refundIds);
        return { dispatchedCount: refundIds.length };
    }

    async function notify(refund, status) {
        try {
            await refundEvents.publish(
                buildRefundUpdatedEvent({
                    refund,
                    status,
                    occurredAt: clock(),
                }),
            );
        } catch (error) {
            logger.error("Failed to publish refund event", {
                refundId: refund.id,
                status,
                error: serializeError(error),
            });
        }
    }

    async function failRefund(refund, reason) {
        const isFailed = await refundRepository.markFailedIfOpen(refund.id);
        if (isFailed) {
            logger.error("Refund failed", { refundId: refund.id, reason });
            await notify(refund, REFUND_STATUSES.FAILED);
        }
    }

    async function requestStripeRefund(refund) {
        const stripeRefund = await stripeGateway.refundPayment({
            refundId: refund.id,
            intentId: refund.intentId,
            amount: refund.amount,
        });
        if (FAILED_STRIPE_REFUND_STATUSES.includes(stripeRefund.status)) {
            throw new PaymentRefusedError();
        }
        if (stripeRefund.status !== STRIPE_REFUND_STATUSES.SUCCEEDED) {
            throw new RefundNotSettledError(stripeRefund.status);
        }
        return stripeRefund;
    }

    async function handleStripeFailure(refund, error, attempt) {
        if (error instanceof PaymentRefusedError) {
            await failRefund(refund, "refused");
            throw new PermanentJobError("Refund refused by Stripe", {
                cause: error,
            });
        }
        if (attempt >= JOB_MAX_ATTEMPTS) {
            await failRefund(refund, "attempts exhausted");
        }
        throw error;
    }

    async function processRefund(refundId, { attempt = 1 } = {}) {
        const refund = await refundRepository.findForProcessing(refundId);
        if (!refund) {
            throw new PermanentJobError("Refund not found");
        }
        if (refund.status === REFUND_STATUSES.COMPLETED) {
            return { outcome: REFUND_OUTCOMES.ALREADY_COMPLETED };
        }
        if (!refund.intentId) {
            await failRefund(refund, "payment without intent");
            throw new PermanentJobError("Refund payment has no intent");
        }
        await refundRepository.markProcessingIfOpen(refundId);
        const stripeRefund = await requestStripeRefund(refund).catch((error) =>
            handleStripeFailure(refund, error, attempt),
        );
        const isCompleted = await refundRepository.markCompletedIfOpen(
            refundId,
            stripeRefund.id,
        );
        if (!isCompleted) {
            return { outcome: REFUND_OUTCOMES.ALREADY_COMPLETED };
        }
        logger.info("Refund completed", { refundId });
        await notify(refund, REFUND_STATUSES.COMPLETED);
        return { outcome: REFUND_OUTCOMES.COMPLETED };
    }

    return Object.freeze({
        requestRoomRefunds,
        dispatchRefunds,
        hasStaleRequestedRefunds,
        dispatchStaleRefunds,
        processRefund,
    });
}

export const refundService = createRefundService();
