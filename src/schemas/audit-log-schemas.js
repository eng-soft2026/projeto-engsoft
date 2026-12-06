import { z } from "zod";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../constants/audit.js";
import { isValidRequestId } from "../lib/request-id.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { paginationQuerySchema } from "./pagination.js";

function createPeriodDateSchema(label) {
    return z
        .string({ error: `Informe a data ${label} do período.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data ${label} do período inválida. Use o formato AAAA-MM-DD.`,
        })
        .optional();
}

export const listAuditLogsQuerySchema = paginationQuerySchema
    .extend({
        actor: z.uuid({ error: "Identificador do ator inválido." }).optional(),
        action: z
            .enum(Object.values(AUDIT_ACTIONS), {
                error: "Ação de auditoria inválida.",
            })
            .optional(),
        entity: z
            .enum(Object.values(AUDIT_ENTITY_TYPES), {
                error: "Entidade de auditoria inválida.",
            })
            .optional(),
        entityId: z
            .uuid({ error: "Identificador da entidade inválido." })
            .optional(),
        result: z
            .enum(Object.values(AUDIT_RESULTS), {
                error: "Resultado de auditoria inválido.",
            })
            .optional(),
        requestId: z
            .string({ error: "Identificador da requisição inválido." })
            .trim()
            .refine(isValidRequestId, {
                error: "Identificador da requisição inválido.",
            })
            .optional(),
        from: createPeriodDateSchema("inicial"),
        to: createPeriodDateSchema("final"),
    })
    .refine(({ from, to }) => !from || !to || from <= to, {
        error: "A data final não pode ser anterior à data inicial.",
        path: ["to"],
    });
