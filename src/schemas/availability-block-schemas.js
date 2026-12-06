import { z } from "zod";
import { isValidCalendarDate } from "../utils/calendar-date.js";

export const MAX_BLOCK_REASON_LENGTH = 500;

function createCalendarDateSchema(label) {
    return z
        .string({ error: `Informe a ${label}.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `${label[0].toUpperCase()}${label.slice(1)} inválida. Use o formato AAAA-MM-DD.`,
        });
}

export const createAvailabilityBlockSchema = z
    .object(
        {
            startDate: createCalendarDateSchema("data inicial"),
            endDate: createCalendarDateSchema("data final"),
            reason: z
                .string({ error: "Informe o motivo do bloqueio." })
                .trim()
                .min(1, { error: "Informe o motivo do bloqueio." })
                .max(MAX_BLOCK_REASON_LENGTH, {
                    error: `O motivo deve ter no máximo ${MAX_BLOCK_REASON_LENGTH} caracteres.`,
                }),
        },
        { error: "Envie os dados do bloqueio." },
    )
    .refine(({ startDate, endDate }) => endDate > startDate, {
        error: "A data final deve ser posterior à inicial.",
        path: ["endDate"],
    });

export const availabilityBlockParamsSchema = z.object(
    { id: z.uuid({ error: "Identificador de bloqueio inválido." }) },
    { error: "Identificador de bloqueio inválido." },
);
