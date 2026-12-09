import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../constants/audit.js";
import {
    ADMIN_JOB_STATUS_FILTERS,
    DEFAULT_ADMIN_JOB_STATUS_FILTER,
    JOB_EXECUTION_STATUSES,
    JOB_REDACTED_VALUE,
} from "../constants/job-execution.js";
import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { USER_ROLES } from "../constants/user-roles.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
} from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { auditLogger as defaultAuditLogger } from "../modules/audit/audit-logger.js";
import { jobPublisher as defaultJobPublisher } from "../modules/jobs/job-publisher.js";
import { jobExecutionRepository as defaultJobExecutionRepository } from "../repositories/job-execution-repository.js";

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function createJobNotFoundError() {
    return new NotFoundError(ERROR_CODES.JOB_NOT_FOUND, "Job não encontrado.");
}

function createJobNotDeadLetteredError() {
    return new ConflictError(
        ERROR_CODES.JOB_NOT_DEAD_LETTERED,
        "Somente jobs com falha definitiva podem ser reenfileirados.",
    );
}

function createJobNotRequeueableError() {
    return new ConflictError(
        ERROR_CODES.JOB_NOT_REQUEUEABLE,
        "Este job tem dados mascarados e não pode ser reenfileirado.",
    );
}

function hasRedactedValue(value) {
    if (value === JOB_REDACTED_VALUE) {
        return true;
    }
    if (value === null || typeof value !== "object") {
        return false;
    }
    return Object.values(value).some(hasRedactedValue);
}

export function presentAdminJob(job) {
    return {
        id: job.id,
        type: job.type,
        status: job.status,
        attempts: job.attempts,
        lastError: job.lastError,
        payload: job.payload,
        referenceType: job.referenceType,
        referenceId: job.referenceId,
        correlationId: job.correlationId,
        scheduledAt: job.scheduledAt,
        executedAt: job.executedAt,
        createdAt: job.createdAt,
    };
}

export function createAdminJobService({
    jobExecutionRepository = defaultJobExecutionRepository,
    jobPublisher = defaultJobPublisher,
    auditLogger = defaultAuditLogger,
    transactionRunner = defaultTransactionRunner,
    clock = () => new Date(),
    logger = defaultLogger,
} = {}) {
    async function listJobs(
        admin,
        {
            status = DEFAULT_ADMIN_JOB_STATUS_FILTER,
            type,
            page = 1,
            pageSize = DEFAULT_PAGE_SIZE,
        } = {},
    ) {
        assertAdmin(admin);
        const filter = { status: ADMIN_JOB_STATUS_FILTERS[status], type };
        const skipTake = getSkipTake({ page, pageSize });
        const [jobs, total] = await Promise.all([
            jobExecutionRepository.listForAdmin({ ...filter, ...skipTake }),
            jobExecutionRepository.countForAdmin(filter),
        ]);
        return {
            items: jobs.map(presentAdminJob),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    function markForRequeue(admin, jobId, reason, context) {
        return transactionRunner.run(async (client) => {
            const job = await jobExecutionRepository.findForAdmin(
                jobId,
                client,
            );
            if (!job) {
                throw createJobNotFoundError();
            }
            if (job.status !== JOB_EXECUTION_STATUSES.DEAD_LETTERED) {
                throw createJobNotDeadLetteredError();
            }
            if (hasRedactedValue(job.payload)) {
                throw createJobNotRequeueableError();
            }
            const wasMarked =
                await jobExecutionRepository.requeueIfDeadLettered(
                    jobId,
                    clock(),
                    client,
                );
            if (!wasMarked) {
                throw createJobNotDeadLetteredError();
            }
            await auditLogger.recordAdminAction(
                {
                    admin,
                    action: AUDIT_ACTIONS.REQUEUE,
                    entityType: AUDIT_ENTITY_TYPES.JOB_EXECUTION,
                    entityId: jobId,
                    beforeData: {
                        type: job.type,
                        status: job.status,
                        attempts: job.attempts,
                        lastError: job.lastError,
                    },
                    afterData: {
                        type: job.type,
                        status: JOB_EXECUTION_STATUSES.PENDING,
                        attempts: 0,
                    },
                    reason,
                    context,
                },
                client,
            );
            return job;
        });
    }

    async function restoreAfterPublishFailure(job, error) {
        logger.error("Job requeue publish failed", {
            jobId: job.id,
            type: job.type,
            error: serializeError(error),
        });
        try {
            await jobExecutionRepository.restoreDeadLettered(
                job.id,
                job.attempts,
            );
        } catch (restoreError) {
            logger.error("Job requeue restore failed", {
                jobId: job.id,
                type: job.type,
                error: serializeError(restoreError),
            });
        }
    }

    async function requeueJob(admin, jobId, { reason }, context) {
        assertAdmin(admin);
        const job = await markForRequeue(admin, jobId, reason, context);
        try {
            await jobPublisher.publish(job.type, job.payload, { jobId });
        } catch (error) {
            await restoreAfterPublishFailure(job, error);
            throw new ServiceUnavailableError(
                "Não foi possível reenfileirar o job. Tente novamente.",
            );
        }
        const requeued = await jobExecutionRepository.findForAdmin(jobId);
        return { job: presentAdminJob(requeued) };
    }

    return Object.freeze({ listJobs, requeueJob });
}

export const adminJobService = createAdminJobService();
