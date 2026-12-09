import { z } from "zod";
import {
    ADMIN_JOB_STATUS_FILTERS,
    DEFAULT_ADMIN_JOB_STATUS_FILTER,
} from "../constants/job-execution.js";
import { JOB_QUEUE_NAMES } from "../modules/jobs/job-queues.js";
import { reasonSchema } from "./common-schemas.js";
import { paginationQuerySchema } from "./pagination.js";

export const listAdminJobsQuerySchema = paginationQuerySchema.safeExtend({
    status: z
        .enum(Object.keys(ADMIN_JOB_STATUS_FILTERS), {
            error: "Status de job inválido.",
        })
        .default(DEFAULT_ADMIN_JOB_STATUS_FILTER),
    type: z
        .enum(JOB_QUEUE_NAMES, { error: "Tipo de job inválido." })
        .optional(),
});

export const jobParamsSchema = z.object(
    { id: z.uuid({ error: "Identificador de job inválido." }) },
    { error: "Identificador de job inválido." },
);

export const requeueJobSchema = z.object(
    { reason: reasonSchema },
    { error: "Envie o motivo da ação." },
);
