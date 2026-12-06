import { z } from "zod";
import { MAX_IMPRESSION_BATCH_SIZE } from "../constants/search-metrics.js";

const unitIdSchema = z.uuid({ error: "Identificador de unidade inválido." });

const searchIdSchema = z
    .uuid({ error: "Identificador de pesquisa inválido." })
    .optional();

export const recordImpressionsSchema = z.object(
    {
        unitIds: z
            .array(unitIdSchema, { error: "Informe as unidades exibidas." })
            .min(1, { error: "Informe ao menos uma unidade." })
            .max(MAX_IMPRESSION_BATCH_SIZE, {
                error: `Informe no máximo ${MAX_IMPRESSION_BATCH_SIZE} unidades por lote.`,
            })
            .refine((ids) => new Set(ids).size === ids.length, {
                error: "As unidades do lote não podem se repetir.",
            }),
        searchId: searchIdSchema,
    },
    { error: "Informe as unidades exibidas." },
);

export const recordClickSchema = z.object(
    {
        unitId: unitIdSchema,
        searchId: searchIdSchema,
    },
    { error: "Informe a unidade clicada." },
);
