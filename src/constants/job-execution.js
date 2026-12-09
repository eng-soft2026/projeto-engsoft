import { JobExecutionStatus } from "../generated/prisma/enums.ts";

export const JOB_EXECUTION_STATUSES = Object.freeze({ ...JobExecutionStatus });

export const JOB_LAST_ERROR_MAX_LENGTH = 1000;
