import { z } from "zod";
import { MAX_BLOCK_REASON_LENGTH } from "../../schemas/availability-block-schemas.js";
import { isValidCalendarDate } from "../../utils/calendar-date.js";

export const UNIT_BLOCK_TARGET = "UNIT";

export const BLOCK_FORM_DEFAULT_VALUES = Object.freeze({
    target: UNIT_BLOCK_TARGET,
    startDate: "",
    endDate: "",
    reason: "",
});

function createDateInputSchema(label) {
    return z
        .string()
        .trim()
        .min(1, { error: `Informe a ${label.toLowerCase()}.`, abort: true })
        .refine(isValidCalendarDate, { error: `${label} inválida.` });
}

export function createBlockFormSchema(today) {
    return z
        .object({
            target: z.string().min(1, { error: "Escolha o que bloquear." }),
            startDate: createDateInputSchema("Data inicial"),
            endDate: createDateInputSchema("Data final"),
            reason: z
                .string()
                .trim()
                .min(1, { error: "Informe o motivo do bloqueio." })
                .max(MAX_BLOCK_REASON_LENGTH, {
                    error: `O motivo deve ter no máximo ${MAX_BLOCK_REASON_LENGTH} caracteres.`,
                }),
        })
        .refine(({ startDate, endDate }) => endDate > startDate, {
            error: "A data final deve ser posterior à inicial.",
            path: ["endDate"],
        })
        .refine(({ startDate }) => startDate >= today, {
            error: "A data inicial não pode ser anterior a hoje.",
            path: ["startDate"],
        });
}

export function buildBlockRequestPath(unitId, target) {
    if (target === UNIT_BLOCK_TARGET) {
        return `/api/units/${unitId}/blocks`;
    }
    return `/api/rooms/${target}/blocks`;
}

export function toBlockRequestBody({ startDate, endDate, reason }) {
    return { startDate, endDate, reason };
}

export function isBlockRemovable(block, today) {
    return block.endDate > today;
}
