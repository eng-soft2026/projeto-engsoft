import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { appMetrics as defaultMetrics } from "../lib/metrics.js";
import { deadLetterQueueStats as defaultDeadLetterQueueStats } from "../modules/jobs/dead-letter-queue-stats.js";
import { jobExecutionRepository as defaultJobExecutionRepository } from "../repositories/job-execution-repository.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";

function toJobExecutionCounts(groups) {
    return groups.map(({ type, status, _count }) => ({
        type,
        status,
        count: _count._all,
    }));
}

function toPaymentCounts(groups) {
    return groups.map(({ status, _count }) => ({
        status,
        count: _count._all,
    }));
}

export function createMetricsService({
    metrics = defaultMetrics,
    jobExecutionRepository = defaultJobExecutionRepository,
    paymentRepository = defaultPaymentRepository,
    deadLetterQueueStats = defaultDeadLetterQueueStats,
    logger = defaultLogger,
} = {}) {
    async function refreshStoredCounts() {
        try {
            const [jobGroups, paymentGroups] = await Promise.all([
                jobExecutionRepository.groupByTypeAndStatus(),
                paymentRepository.groupByStatus(),
            ]);
            metrics.setJobExecutionCounts(toJobExecutionCounts(jobGroups));
            metrics.setPaymentCounts(toPaymentCounts(paymentGroups));
        } catch (error) {
            metrics.setJobExecutionCounts([]);
            metrics.setPaymentCounts([]);
            logger.warn("Stored metrics not refreshed", {
                error: serializeError(error),
            });
        }
    }

    async function refreshDeadLetterQueueDepths() {
        try {
            metrics.setDeadLetterQueueDepths(
                await deadLetterQueueStats.readDepths(),
            );
        } catch (error) {
            metrics.setDeadLetterQueueDepths([]);
            logger.warn("Dead-letter queue metrics not refreshed", {
                error: serializeError(error),
            });
        }
    }

    return Object.freeze({
        async renderMetrics() {
            await Promise.all([
                refreshStoredCounts(),
                refreshDeadLetterQueueDepths(),
            ]);
            return {
                contentType: metrics.contentType,
                body: await metrics.render(),
            };
        },
    });
}

export const metricsService = createMetricsService();
