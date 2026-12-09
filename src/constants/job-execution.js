import { JobExecutionStatus } from "../generated/prisma/enums.ts";

export const JOB_EXECUTION_STATUSES = Object.freeze({ ...JobExecutionStatus });

export const JOB_LAST_ERROR_MAX_LENGTH = 1000;

export const JOB_REDACTED_VALUE = "[REDACTED]";

export const ADMIN_JOB_STATUS_FILTERS = Object.freeze({
    failed: JOB_EXECUTION_STATUSES.DEAD_LETTERED,
    retrying: JOB_EXECUTION_STATUSES.RETRY_SCHEDULED,
});

export const DEFAULT_ADMIN_JOB_STATUS_FILTER = "failed";
