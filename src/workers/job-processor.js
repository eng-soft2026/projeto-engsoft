import {
    JOB_EXECUTION_STATUSES,
    JOB_LAST_ERROR_MAX_LENGTH,
} from "../constants/job-execution.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    appMetrics as defaultMetrics,
    JOB_METRIC_OUTCOMES,
} from "../lib/metrics.js";
import { runWithRequestStore } from "../lib/request-store.js";
import {
    publishJobMessage,
    publishRawMessage,
} from "../modules/jobs/job-message.js";
import { jobEnvelopeSchema } from "../modules/jobs/job-publisher.js";
import {
    buildDeadLetterQueueName,
    buildRetryQueueName,
    JOB_MAX_ATTEMPTS,
    JOB_RETRY_DELAY_MS,
} from "../modules/jobs/job-queues.js";
import { PermanentJobError } from "../modules/jobs/permanent-job-error.js";
import { jobExecutionRepository as defaultJobExecutionRepository } from "../repositories/job-execution-repository.js";
import { maskSensitiveFields } from "./job-handler-registry.js";

const DELIVERY_ACTIONS = Object.freeze({
    RUN: "RUN",
    SKIP: "SKIP",
    REPUBLISH_RETRY: "REPUBLISH_RETRY",
    REPUBLISH_DEAD_LETTER: "REPUBLISH_DEAD_LETTER",
});

function parseEnvelope(content, queue) {
    try {
        const envelope = jobEnvelopeSchema.parse(
            JSON.parse(content.toString("utf8")),
        );
        return envelope.type === queue ? envelope : null;
    } catch {
        return null;
    }
}

function resolveDeliveryAction(state, attempt, isRedelivered) {
    if (!state) {
        return DELIVERY_ACTIONS.RUN;
    }
    if (state.status === JOB_EXECUTION_STATUSES.COMPLETED) {
        return DELIVERY_ACTIONS.SKIP;
    }
    if (state.status === JOB_EXECUTION_STATUSES.DEAD_LETTERED) {
        return isRedelivered
            ? DELIVERY_ACTIONS.REPUBLISH_DEAD_LETTER
            : DELIVERY_ACTIONS.SKIP;
    }
    if (state.attempts > attempt) {
        return DELIVERY_ACTIONS.SKIP;
    }
    const isRetryAlreadyRecorded =
        state.status === JOB_EXECUTION_STATUSES.RETRY_SCHEDULED &&
        state.attempts === attempt;
    if (!isRetryAlreadyRecorded) {
        return DELIVERY_ACTIONS.RUN;
    }
    return isRedelivered
        ? DELIVERY_ACTIONS.REPUBLISH_RETRY
        : DELIVERY_ACTIONS.SKIP;
}

function describeError(error) {
    const description =
        error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error);
    return description.slice(0, JOB_LAST_ERROR_MAX_LENGTH);
}

async function parsePayload(handler, payload) {
    const result = await handler.payloadSchema.safeParseAsync(payload);
    if (result.success) {
        return result.data;
    }
    const invalidPaths = result.error.issues.map(
        (issue) => issue.path.join(".") || "(root)",
    );
    throw new PermanentJobError(
        `Invalid payload: ${[...new Set(invalidPaths)].join(", ")}`,
    );
}

export function createJobProcessor({
    registry,
    jobExecutionRepository = defaultJobExecutionRepository,
    clock = () => new Date(),
    logger = defaultLogger,
    metrics = defaultMetrics,
}) {
    function buildLogContext({ jobId, type, attempt, correlationId }) {
        return { jobId, type, attempt, correlationId };
    }

    function publishRetry(channel, envelope) {
        return publishJobMessage(channel, buildRetryQueueName(envelope.type), {
            ...envelope,
            attempt: envelope.attempt + 1,
        });
    }

    function publishDeadLetter(channel, envelope) {
        return publishJobMessage(
            channel,
            buildDeadLetterQueueName(envelope.type),
            envelope,
        );
    }

    async function startAttempt(handler, envelope, state) {
        const { jobId, type, payload, attempt, correlationId, createdAt } =
            envelope;
        if (!state) {
            await jobExecutionRepository.createProcessing({
                id: jobId,
                type,
                attempts: attempt,
                payload: maskSensitiveFields(payload, handler.sensitiveFields),
                correlationId,
                scheduledAt: new Date(createdAt),
            });
            return;
        }
        const hasStarted = await jobExecutionRepository.markProcessing(
            jobId,
            attempt,
        );
        if (!hasStarted) {
            throw new Error(`Job ${jobId} changed state before it started`);
        }
    }

    async function runHandler(handler, envelope) {
        try {
            const payload = await parsePayload(handler, envelope.payload);
            await handler.handle(payload, {
                jobId: envelope.jobId,
                attempt: envelope.attempt,
                correlationId: envelope.correlationId,
            });
            return { isSuccessful: true };
        } catch (error) {
            return { isSuccessful: false, error };
        }
    }

    async function recordFailure(channel, envelope, error) {
        const { jobId, type, attempt } = envelope;
        const lastError = describeError(error);
        const context = {
            ...buildLogContext(envelope),
            error: serializeError(error),
        };
        const isFinal =
            error instanceof PermanentJobError || attempt >= JOB_MAX_ATTEMPTS;
        if (isFinal) {
            const isRecorded = await jobExecutionRepository.markDeadLettered(
                jobId,
                attempt,
                { lastError },
            );
            if (isRecorded) {
                await publishDeadLetter(channel, envelope);
                metrics.recordJobAttempt(
                    type,
                    JOB_METRIC_OUTCOMES.DEAD_LETTERED,
                );
                logger.error("Job dead-lettered", {
                    ...context,
                    deadLetterQueue: buildDeadLetterQueueName(type),
                });
            }
            return;
        }
        const isRecorded = await jobExecutionRepository.markRetryScheduled(
            jobId,
            attempt,
            {
                lastError,
                scheduledAt: new Date(clock().getTime() + JOB_RETRY_DELAY_MS),
            },
        );
        if (isRecorded) {
            await publishRetry(channel, envelope);
            metrics.recordJobAttempt(type, JOB_METRIC_OUTCOMES.RETRY_SCHEDULED);
            logger.warn("Job retry scheduled", context);
        }
    }

    async function runAttempt(channel, envelope, state) {
        const { jobId, type, attempt } = envelope;
        const handler = registry.get(type);
        await startAttempt(handler, envelope, state);
        const result = await runHandler(handler, envelope);
        if (!result.isSuccessful) {
            await recordFailure(channel, envelope, result.error);
            return;
        }
        await jobExecutionRepository.markCompleted(jobId, attempt, clock());
        metrics.recordJobAttempt(type, JOB_METRIC_OUTCOMES.COMPLETED);
        logger.info("Job completed", buildLogContext(envelope));
    }

    async function processEnvelope(channel, envelope, isRedelivered) {
        const { jobId, attempt } = envelope;
        const state = await jobExecutionRepository.findState(jobId);
        const action = resolveDeliveryAction(state, attempt, isRedelivered);
        if (action === DELIVERY_ACTIONS.RUN) {
            await runAttempt(channel, envelope, state);
            return;
        }
        if (action === DELIVERY_ACTIONS.REPUBLISH_RETRY) {
            await publishRetry(channel, envelope);
        }
        if (action === DELIVERY_ACTIONS.REPUBLISH_DEAD_LETTER) {
            await publishDeadLetter(channel, envelope);
        }
        logger.info("Job delivery not executed", {
            ...buildLogContext(envelope),
            action,
        });
    }

    return Object.freeze({
        async process(channel, queue, message) {
            const envelope = parseEnvelope(message.content, queue);
            if (!envelope) {
                await publishRawMessage(
                    channel,
                    buildDeadLetterQueueName(queue),
                    message.content,
                );
                metrics.recordJobAttempt(
                    queue,
                    JOB_METRIC_OUTCOMES.DEAD_LETTERED,
                );
                logger.error("Invalid job envelope dead-lettered", {
                    queue,
                    deadLetterQueue: buildDeadLetterQueueName(queue),
                });
                channel.ack(message);
                return;
            }
            await runWithRequestStore(
                { requestId: envelope.correlationId },
                () =>
                    processEnvelope(
                        channel,
                        envelope,
                        message.fields.redelivered,
                    ),
            );
            channel.ack(message);
        },
    });
}
