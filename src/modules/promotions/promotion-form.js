import { z } from "zod";
import {
    DISCOUNT_TYPES,
    MAX_PERCENTAGE_DISCOUNT,
    MAX_PROMOTION_MINIMUM_NIGHTS,
    MAX_PROMOTION_NAME_LENGTH,
    MAX_PROMOTION_TARGETS,
    MAX_PROMOTION_USAGE_LIMIT,
    MIN_FIXED_DISCOUNT,
    MIN_PERCENTAGE_DISCOUNT,
} from "../../constants/promotion.js";
import { MAX_PRICE_INTEGER_DIGITS } from "../../constants/room.js";
import { isValidCalendarDate } from "../../utils/calendar-date.js";
import { createDecimalInputSchema } from "../room-types/room-type-form.js";

const TARGET_KEY_SEPARATOR = ":";
const INTEGER_PATTERN = /^\d+$/;
const DEFAULT_MINIMUM_NIGHTS = "1";

export const PERCENTAGE_DISCOUNT_MESSAGE =
    "O desconto percentual deve estar entre 1% e 70%.";
export const FIXED_DISCOUNT_MESSAGE =
    "O desconto fixo deve ser de pelo menos R$ 1,00 por diária.";
export const VALIDITY_RANGE_MESSAGE =
    "O fim da validade deve ser igual ou posterior ao início.";
export const STAY_RANGE_MESSAGE =
    "O fim do período de hospedagem deve ser igual ou posterior ao início.";
export const PAST_VALIDITY_MESSAGE =
    "O fim da validade não pode ser anterior a hoje.";
export const TARGETS_REQUIRED_MESSAGE =
    "Selecione ao menos um alvo para a promoção.";

export const PROMOTION_FORM_DEFAULT_VALUES = Object.freeze({
    name: "",
    discountType: DISCOUNT_TYPES.PERCENTAGE,
    discountValue: "",
    validFrom: "",
    validUntil: "",
    stayFrom: "",
    stayUntil: "",
    minimumNights: DEFAULT_MINIMUM_NIGHTS,
    minimumSubtotalAmount: "",
    usageLimit: "",
    isActive: true,
    targets: Object.freeze([]),
});

const SCALAR_FIELDS = Object.freeze([
    "name",
    "discountType",
    "discountValue",
    "validFrom",
    "validUntil",
    "stayFrom",
    "stayUntil",
    "minimumNights",
    "minimumSubtotalAmount",
    "usageLimit",
]);

export function toTargetKey({ type, id }) {
    return `${type}${TARGET_KEY_SEPARATOR}${id}`;
}

export function fromTargetKey(key) {
    const separatorIndex = key.indexOf(TARGET_KEY_SEPARATOR);
    return {
        type: key.slice(0, separatorIndex),
        id: key.slice(separatorIndex + 1),
    };
}

function createDateInputSchema(label) {
    return z
        .string()
        .trim()
        .min(1, { error: `Informe ${label}.`, abort: true })
        .refine(isValidCalendarDate, { error: `Data inválida para ${label}.` });
}

function isIntegerWithin(value, max) {
    if (!INTEGER_PATTERN.test(value)) {
        return false;
    }
    const number = Number(value);
    return number >= 1 && number <= max;
}

function createIntegerInputSchema(label, max) {
    return z
        .string()
        .trim()
        .refine((value) => isIntegerWithin(value, max), {
            error: `${label} deve ser um número inteiro de 1 a ${max}.`,
        })
        .transform(Number);
}

function createOptionalIntegerInputSchema(label, max) {
    return z
        .string()
        .trim()
        .refine((value) => value === "" || isIntegerWithin(value, max), {
            error: `${label} deve ser um número inteiro de 1 a ${max}.`,
        })
        .transform((value) => (value === "" ? null : Number(value)));
}

function createOptionalDecimalInputSchema(label, maxIntegerDigits) {
    const decimalSchema = createDecimalInputSchema(label, maxIntegerDigits);
    return z
        .string()
        .trim()
        .refine(
            (value) => value === "" || decimalSchema.safeParse(value).success,
            {
                error: "Valor inválido. Use um número positivo com até 2 casas decimais.",
            },
        )
        .transform((value) =>
            value === "" ? null : decimalSchema.parse(value),
        );
}

export function isDiscountWithinLimits(discountType, discountValue) {
    const value = Number(discountValue);
    if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
        return (
            value >= MIN_PERCENTAGE_DISCOUNT && value <= MAX_PERCENTAGE_DISCOUNT
        );
    }
    return value >= Number(MIN_FIXED_DISCOUNT);
}

function addTermIssues(values, context, { today, originalValidUntil }) {
    if (!isDiscountWithinLimits(values.discountType, values.discountValue)) {
        context.addIssue({
            code: "custom",
            message:
                values.discountType === DISCOUNT_TYPES.PERCENTAGE
                    ? PERCENTAGE_DISCOUNT_MESSAGE
                    : FIXED_DISCOUNT_MESSAGE,
            path: ["discountValue"],
        });
    }
    if (values.validFrom > values.validUntil) {
        context.addIssue({
            code: "custom",
            message: VALIDITY_RANGE_MESSAGE,
            path: ["validUntil"],
        });
    }
    if (values.stayFrom > values.stayUntil) {
        context.addIssue({
            code: "custom",
            message: STAY_RANGE_MESSAGE,
            path: ["stayUntil"],
        });
    }
    if (values.validUntil < today && values.validUntil !== originalValidUntil) {
        context.addIssue({
            code: "custom",
            message: PAST_VALIDITY_MESSAGE,
            path: ["validUntil"],
        });
    }
}

export function createPromotionFormSchema({
    today,
    originalValidUntil = null,
}) {
    return z
        .object({
            name: z
                .string()
                .trim()
                .min(1, { error: "Informe o nome da promoção." })
                .max(MAX_PROMOTION_NAME_LENGTH, {
                    error: `O nome deve ter no máximo ${MAX_PROMOTION_NAME_LENGTH} caracteres.`,
                }),
            discountType: z.enum(Object.values(DISCOUNT_TYPES), {
                error: "Selecione o tipo de desconto.",
            }),
            discountValue: createDecimalInputSchema(
                "o valor do desconto",
                MAX_PRICE_INTEGER_DIGITS,
            ),
            validFrom: createDateInputSchema("o início da validade"),
            validUntil: createDateInputSchema("o fim da validade"),
            stayFrom: createDateInputSchema("o início da hospedagem"),
            stayUntil: createDateInputSchema("o fim da hospedagem"),
            minimumNights: createIntegerInputSchema(
                "O mínimo de noites",
                MAX_PROMOTION_MINIMUM_NIGHTS,
            ),
            minimumSubtotalAmount: createOptionalDecimalInputSchema(
                "o subtotal mínimo",
                MAX_PRICE_INTEGER_DIGITS,
            ),
            usageLimit: createOptionalIntegerInputSchema(
                "O limite de usos",
                MAX_PROMOTION_USAGE_LIMIT,
            ),
            isActive: z.boolean(),
            targets: z
                .array(z.string())
                .min(1, { error: TARGETS_REQUIRED_MESSAGE })
                .max(MAX_PROMOTION_TARGETS, {
                    error: `A promoção pode ter no máximo ${MAX_PROMOTION_TARGETS} alvos.`,
                }),
        })
        .superRefine((values, context) =>
            addTermIssues(values, context, { today, originalValidUntil }),
        );
}

function toInputDecimal(value) {
    return value === null || value === undefined
        ? ""
        : String(value).replace(".", ",");
}

export function toPromotionFormValues(promotion) {
    return {
        name: promotion.name,
        discountType: promotion.discountType,
        discountValue: toInputDecimal(promotion.discountValue),
        validFrom: promotion.validFrom,
        validUntil: promotion.validUntil,
        stayFrom: promotion.stayFrom,
        stayUntil: promotion.stayUntil,
        minimumNights: String(promotion.minimumNights),
        minimumSubtotalAmount: toInputDecimal(promotion.minimumSubtotalAmount),
        usageLimit:
            promotion.usageLimit === null ? "" : String(promotion.usageLimit),
        isActive: promotion.isActive,
        targets: promotion.targets.map(toTargetKey),
    };
}

export function toCreatePromotionPayload(values) {
    return {
        ...Object.fromEntries(
            SCALAR_FIELDS.map((field) => [field, values[field]]),
        ),
        isActive: values.isActive,
        targets: values.targets.map(fromTargetKey),
    };
}

function hasSameTargets(promotion, targetKeys) {
    const current = promotion.targets.map(toTargetKey).sort();
    const next = [...targetKeys].sort();
    return (
        current.length === next.length &&
        current.every((key, index) => key === next[index])
    );
}

export function buildPromotionChanges(promotion, values) {
    const changes = Object.fromEntries(
        SCALAR_FIELDS.filter((field) => values[field] !== promotion[field]).map(
            (field) => [field, values[field]],
        ),
    );
    if (!hasSameTargets(promotion, values.targets)) {
        changes.targets = values.targets.map(fromTargetKey);
    }
    return changes;
}
