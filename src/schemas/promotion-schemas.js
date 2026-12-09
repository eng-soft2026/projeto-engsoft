import { z } from "zod";
import {
    DISCOUNT_TYPES,
    MAX_PROMOTION_MINIMUM_NIGHTS,
    MAX_PROMOTION_NAME_LENGTH,
    MAX_PROMOTION_TARGETS,
    MAX_PROMOTION_USAGE_LIMIT,
    PROMOTION_TARGET_TYPES,
} from "../constants/promotion.js";
import { MAX_PRICE_INTEGER_DIGITS } from "../constants/room.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { createPositiveDecimalSchema } from "./decimal-schemas.js";
import { paginationQuerySchema } from "./pagination.js";

const DEFAULT_MINIMUM_NIGHTS = 1;

function createDateSchema(label) {
    return z
        .string({ error: `Informe ${label}.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data inválida para ${label}. Use o formato AAAA-MM-DD.`,
        });
}

function createCountSchema(label, max) {
    const message = `${label} deve ser um número inteiro de 1 a ${max}.`;
    return z
        .number({ error: message })
        .int({ error: message })
        .min(1, { error: message })
        .max(max, { error: message });
}

function hasAnyChange(data) {
    return Object.values(data).some((value) => value !== undefined);
}

function hasUniqueTargets(targets) {
    return (
        new Set(targets.map(({ type, id }) => `${type}:${id}`)).size ===
        targets.length
    );
}

const nameSchema = z
    .string({ error: "Informe o nome da promoção." })
    .trim()
    .min(1, { error: "Informe o nome da promoção." })
    .max(MAX_PROMOTION_NAME_LENGTH, {
        error: `O nome deve ter no máximo ${MAX_PROMOTION_NAME_LENGTH} caracteres.`,
    });

const discountTypeSchema = z.enum(Object.values(DISCOUNT_TYPES), {
    error: "Tipo de desconto inválido.",
});

const discountValueSchema = createPositiveDecimalSchema(
    "o valor do desconto",
    MAX_PRICE_INTEGER_DIGITS,
);

const minimumSubtotalSchema = createPositiveDecimalSchema(
    "o subtotal mínimo",
    MAX_PRICE_INTEGER_DIGITS,
).nullable();

const minimumNightsSchema = createCountSchema(
    "O mínimo de noites",
    MAX_PROMOTION_MINIMUM_NIGHTS,
);

const usageLimitSchema = createCountSchema(
    "O limite de usos",
    MAX_PROMOTION_USAGE_LIMIT,
).nullable();

const targetsSchema = z
    .array(
        z.object(
            {
                type: z.enum(Object.values(PROMOTION_TARGET_TYPES), {
                    error: "Tipo de alvo inválido.",
                }),
                id: z.uuid({ error: "Identificador de alvo inválido." }),
            },
            { error: "Alvo inválido." },
        ),
        { error: "Informe os alvos da promoção." },
    )
    .min(1, { error: "Informe ao menos um alvo para a promoção." })
    .max(MAX_PROMOTION_TARGETS, {
        error: `A promoção pode ter no máximo ${MAX_PROMOTION_TARGETS} alvos.`,
    })
    .refine(hasUniqueTargets, { error: "Não repita alvos na promoção." });

const validFromSchema = createDateSchema("o início da validade");
const validUntilSchema = createDateSchema("o fim da validade");
const stayFromSchema = createDateSchema("o início do período de hospedagem");
const stayUntilSchema = createDateSchema("o fim do período de hospedagem");

export const createPromotionSchema = z.object(
    {
        name: nameSchema,
        discountType: discountTypeSchema,
        discountValue: discountValueSchema,
        validFrom: validFromSchema,
        validUntil: validUntilSchema,
        stayFrom: stayFromSchema,
        stayUntil: stayUntilSchema,
        minimumNights: minimumNightsSchema.default(DEFAULT_MINIMUM_NIGHTS),
        minimumSubtotalAmount: minimumSubtotalSchema.default(null),
        usageLimit: usageLimitSchema.default(null),
        isActive: z
            .boolean({ error: "Informe se a promoção começa ativa." })
            .default(true),
        targets: targetsSchema,
    },
    { error: "Envie os dados da promoção." },
);

export const updatePromotionSchema = z
    .object(
        {
            name: nameSchema.optional(),
            discountType: discountTypeSchema.optional(),
            discountValue: discountValueSchema.optional(),
            validFrom: validFromSchema.optional(),
            validUntil: validUntilSchema.optional(),
            stayFrom: stayFromSchema.optional(),
            stayUntil: stayUntilSchema.optional(),
            minimumNights: minimumNightsSchema.optional(),
            minimumSubtotalAmount: minimumSubtotalSchema.optional(),
            usageLimit: usageLimitSchema.optional(),
            targets: targetsSchema.optional(),
        },
        { error: "Envie os dados da promoção." },
    )
    .refine(hasAnyChange, {
        error: "Informe ao menos um campo para atualizar.",
    });

export const promotionQuerySchema = paginationQuerySchema.safeExtend({
    hotelId: z.uuid({ error: "Identificador de hotel inválido." }).optional(),
});

export const promotionParamsSchema = z.object(
    { id: z.uuid({ error: "Identificador de promoção inválido." }) },
    { error: "Identificador de promoção inválido." },
);
