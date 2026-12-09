import { JOB_EXECUTION_STATUSES } from "../constants/job-execution.js";
import { getPrisma } from "../lib/prisma.js";

const JOB_STATE_FIELDS = { id: true, status: true, attempts: true };

const ADMIN_JOB_FIELDS = {
    id: true,
    type: true,
    referenceType: true,
    referenceId: true,
    status: true,
    attempts: true,
    payload: true,
    lastError: true,
    correlationId: true,
    scheduledAt: true,
    executedAt: true,
    createdAt: true,
};

function buildAdminWhere({ status, type }) {
    return type ? { status, type } : { status };
}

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

        listForAdmin({ status, type, skip, take }, client = getClient()) {
            return client.jobExecution.findMany({
                where: buildAdminWhere({ status, type }),
                select: ADMIN_JOB_FIELDS,
                orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                skip,
                take,
            });
        },

        countForAdmin({ status, type }, client = getClient()) {
            return client.jobExecution.count({
                where: buildAdminWhere({ status, type }),
            });
        },

        findForAdmin(id, client = getClient()) {
            return client.jobExecution.findUnique({
                where: { id },
                select: ADMIN_JOB_FIELDS,
            });
        },

        async requeueIfDeadLettered(id, scheduledAt, client = getClient()) {
            const { count } = await client.jobExecution.updateMany({
                where: { id, status: JOB_EXECUTION_STATUSES.DEAD_LETTERED },
                data: {
                    status: JOB_EXECUTION_STATUSES.PENDING,
                    attempts: 0,
                    scheduledAt,
                },
            });
            return count > 0;
        },

        async restoreDeadLettered(id, attempts, client = getClient()) {
            const { count } = await client.jobExecution.updateMany({
                where: {
                    id,
                    status: JOB_EXECUTION_STATUSES.PENDING,
                    attempts: 0,
                },
                data: {
                    status: JOB_EXECUTION_STATUSES.DEAD_LETTERED,
                    attempts,
                },
            });
            return count > 0;
        },

        groupByTypeAndStatus(client = getClient()) {
            return client.jobExecution.groupBy({
                by: ["type", "status"],
                _count: { _all: true },
            });
        },
    });
}

export const jobExecutionRepository = createJobExecutionRepository();
