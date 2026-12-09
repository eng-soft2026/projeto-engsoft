import { JOB_EXECUTION_STATUSES } from "../constants/job-execution.js";
import { getPrisma } from "../lib/prisma.js";

const JOB_STATE_FIELDS = { id: true, status: true, attempts: true };

const STARTABLE_STATUSES = [
    JOB_EXECUTION_STATUSES.PENDING,
    JOB_EXECUTION_STATUSES.PROCESSING,
    JOB_EXECUTION_STATUSES.RETRY_SCHEDULED,
];

export function createJobExecutionRepository(getClient = getPrisma) {
    async function finishAttempt(id, attempt, data, client) {
        const { count } = await client.jobExecution.updateMany({
            where: {
                id,
                status: JOB_EXECUTION_STATUSES.PROCESSING,
                attempts: attempt,
            },
            data,
        });
        return count > 0;
    }

    return Object.freeze({
        findState(id, client = getClient()) {
            return client.jobExecution.findUnique({
                where: { id },
                select: JOB_STATE_FIELDS,
            });
        },

        createProcessing(data, client = getClient()) {
            return client.jobExecution.create({
                data: { ...data, status: JOB_EXECUTION_STATUSES.PROCESSING },
                select: JOB_STATE_FIELDS,
            });
        },

        async markProcessing(id, attempt, client = getClient()) {
            const { count } = await client.jobExecution.updateMany({
                where: {
                    id,
                    status: { in: STARTABLE_STATUSES },
                    attempts: { lte: attempt },
                },
                data: {
                    status: JOB_EXECUTION_STATUSES.PROCESSING,
                    attempts: attempt,
                },
            });
            return count > 0;
        },

        markCompleted(id, attempt, executedAt, client = getClient()) {
            return finishAttempt(
                id,
                attempt,
                { status: JOB_EXECUTION_STATUSES.COMPLETED, executedAt },
                client,
            );
        },

        markRetryScheduled(
            id,
            attempt,
            { lastError, scheduledAt },
            client = getClient(),
        ) {
            return finishAttempt(
                id,
                attempt,
                {
                    status: JOB_EXECUTION_STATUSES.RETRY_SCHEDULED,
                    lastError,
                    scheduledAt,
                },
                client,
            );
        },

        markDeadLettered(id, attempt, { lastError }, client = getClient()) {
            return finishAttempt(
                id,
                attempt,
                { status: JOB_EXECUTION_STATUSES.DEAD_LETTERED, lastError },
                client,
            );
        },
    });
}

export const jobExecutionRepository = createJobExecutionRepository();
