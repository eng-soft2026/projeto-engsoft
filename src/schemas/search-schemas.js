import { z } from "zod";
import { BED_TYPES } from "../constants/bed-types.js";
import { BRAZIL_COORDINATE_BOUNDS } from "../constants/geocoding.js";
import {
    MAX_AREA_INTEGER_DIGITS,
    MAX_PRICE_INTEGER_DIGITS,
    MAX_ROOM_TYPE_GUESTS,
} from "../constants/room.js";
import {
    DEFAULT_SEARCH_SORT,
    MAX_SEARCH_AMENITIES,
    MAX_SEARCH_RADIUS_KM,
    MAX_SEARCH_RATING,
    MIN_SEARCH_RADIUS_KM,
    MIN_SEARCH_RATING,
    SEARCH_SORTS,
} from "../constants/search.js";
import { BRAZILIAN_STATES } from "../constants/unit.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { compareAmounts } from "../utils/money.js";
import { createPositiveDecimalSchema } from "./decimal-schemas.js";

export const MAX_SEARCH_ROOMS = 20;
const MAX_SEARCH_TEXT_LENGTH = 150;

function emptyToUndefined(value) {
    if (typeof value !== "string") {
        return value;
    }
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
}

function toUpperCaseState(value) {
    const state = emptyToUndefined(value);
    return typeof state === "string" ? state.toUpperCase() : state;
}

function createOptionalTextSchema(label) {
    return z.preprocess(
        emptyToUndefined,
        z
            .string({ error: `${label} inválido.` })
            .max(MAX_SEARCH_TEXT_LENGTH, {
                error: `${label} deve ter no máximo ${MAX_SEARCH_TEXT_LENGTH} caracteres.`,
            })
            .optional(),
    );
}

function createOptionalDateSchema(label) {
    return z.preprocess(
        emptyToUndefined,
        z
            .string()
            .refine(isValidCalendarDate, {
                error: `Data de ${label} inválida. Use o formato AAAA-MM-DD.`,
            })
            .optional(),
    );
}

function createCountSchema(label, { min, max, fallback }) {
    const message = `Informe um número inteiro válido de ${label}.`;
    return z
        .union([z.string(), z.number()], { error: message })
        .pipe(
            z.coerce
                .number({ error: message })
                .int({ error: message })
                .min(min, { error: `Informe no mínimo ${min} ${label}.` })
                .max(max, { error: `Informe no máximo ${max} ${label}.` }),
        )
        .default(fallback);
}

function createOptionalDecimalSchema(label, maxIntegerDigits) {
    return z.preprocess(
        emptyToUndefined,
        createPositiveDecimalSchema(label, maxIntegerDigits).optional(),
    );
}

function createOptionalNumberSchema(label, { min, max }) {
    const message = `Informe ${label} entre ${min} e ${max}.`;
    return z.preprocess(
        emptyToUndefined,
        z
            .union([z.string(), z.number()], { error: message })
            .pipe(
                z.coerce
                    .number({ error: message })
                    .min(min, { error: message })
                    .max(max, { error: message }),
            )
            .optional(),
    );
}

function createFlagSchema(label) {
    return z.preprocess(
        emptyToUndefined,
        z
            .union([z.boolean(), z.enum(["true", "false"])], {
                error: `${label} deve ser true ou false.`,
            })
            .transform(
                (value) => value === true || value === "true" || undefined,
            )
            .optional(),
    );
}

function splitList(value) {
    if (Array.isArray(value)) {
        return value;
    }
    const text = emptyToUndefined(value);
    if (typeof text !== "string") {
        return text;
    }
    return text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

function createListSchema(itemSchema, { label, max }) {
    return z.preprocess(
        splitList,
        z
            .array(itemSchema, { error: `${label} inválidos.` })
            .max(max, { error: `Informe no máximo ${max} ${label}.` })
            .transform((items) => [...new Set(items)].sort())
            .transform((items) => (items.length > 0 ? items : undefined))
            .optional(),
    );
}

function isOrderedRange(min, max) {
    return !min || !max || compareAmounts(min, max) <= 0;
}

function hasAllOrNone(values) {
    const present = values.filter((value) => value !== undefined);
    return present.length === 0 || present.length === values.length;
}

function hasOrigin({ lat, lng }) {
    return lat !== undefined && lng !== undefined;
}

function isPriceSort(sort) {
    return sort === SEARCH_SORTS.PRICE_ASC || sort === SEARCH_SORTS.PRICE_DESC;
}

function hasValidLocation({ lat, lng, radiusKm, sort }) {
    if (hasAllOrNone([lat, lng, radiusKm])) {
        return true;
    }
    return (
        sort === SEARCH_SORTS.DISTANCE &&
        hasOrigin({ lat, lng }) &&
        radiusKm === undefined
    );
}

export const searchQuerySchema = z
    .object(
        {
            q: createOptionalTextSchema("Termo de busca"),
            city: createOptionalTextSchema("Cidade"),
            neighborhood: createOptionalTextSchema("Bairro"),
            state: z.preprocess(
                toUpperCaseState,
                z.enum(BRAZILIAN_STATES, { error: "UF inválida." }).optional(),
            ),
            checkIn: createOptionalDateSchema("check-in"),
            checkOut: createOptionalDateSchema("check-out"),
            adults: createCountSchema("adultos", {
                min: 1,
                max: MAX_ROOM_TYPE_GUESTS,
                fallback: 1,
            }),
            children: createCountSchema("crianças", {
                min: 0,
                max: MAX_ROOM_TYPE_GUESTS,
                fallback: 0,
            }),
            rooms: createCountSchema("quartos", {
                min: 1,
                max: MAX_SEARCH_ROOMS,
                fallback: 1,
            }),
            minPrice: createOptionalDecimalSchema(
                "o preço mínimo",
                MAX_PRICE_INTEGER_DIGITS,
            ),
            maxPrice: createOptionalDecimalSchema(
                "o preço máximo",
                MAX_PRICE_INTEGER_DIGITS,
            ),
            minRating: createOptionalNumberSchema("a nota mínima", {
                min: MIN_SEARCH_RATING,
                max: MAX_SEARCH_RATING,
            }),
            amenityIds: createListSchema(
                z.uuid({ error: "Comodidade inválida." }),
                { label: "comodidades", max: MAX_SEARCH_AMENITIES },
            ),
            accessible: createFlagSchema("Acessibilidade"),
            acceptsPets: createFlagSchema("Aceita pets"),
            bedTypes: createListSchema(
                z.enum(Object.values(BED_TYPES), {
                    error: "Tipo de cama inválido.",
                }),
                {
                    label: "tipos de cama",
                    max: Object.values(BED_TYPES).length,
                },
            ),
            minArea: createOptionalDecimalSchema(
                "a área mínima",
                MAX_AREA_INTEGER_DIGITS,
            ),
            maxArea: createOptionalDecimalSchema(
                "a área máxima",
                MAX_AREA_INTEGER_DIGITS,
            ),
            lat: createOptionalNumberSchema("a latitude", {
                min: BRAZIL_COORDINATE_BOUNDS.minLatitude,
                max: BRAZIL_COORDINATE_BOUNDS.maxLatitude,
            }),
            lng: createOptionalNumberSchema("a longitude", {
                min: BRAZIL_COORDINATE_BOUNDS.minLongitude,
                max: BRAZIL_COORDINATE_BOUNDS.maxLongitude,
            }),
            radiusKm: createOptionalNumberSchema("o raio em km", {
                min: MIN_SEARCH_RADIUS_KM,
                max: MAX_SEARCH_RADIUS_KM,
            }),
            sort: z.preprocess(
                emptyToUndefined,
                z
                    .enum(Object.values(SEARCH_SORTS), {
                        error: "Ordenação inválida.",
                    })
                    .default(DEFAULT_SEARCH_SORT),
            ),
        },
        { error: "Parâmetros de busca inválidos." },
    )
    .refine(({ checkIn, checkOut }) => !checkIn === !checkOut, {
        error: "Informe as datas de check-in e check-out juntas.",
        path: ["checkOut"],
    })
    .refine(
        ({ checkIn, checkOut }) => !checkIn || !checkOut || checkOut > checkIn,
        {
            error: "A data de check-out deve ser posterior à de check-in.",
            path: ["checkOut"],
        },
    )
    .refine(({ adults, children, rooms }) => adults + children >= rooms, {
        error: "Informe ao menos um hóspede por quarto.",
        path: ["rooms"],
    })
    .refine(({ minPrice, maxPrice }) => isOrderedRange(minPrice, maxPrice), {
        error: "O preço mínimo não pode ser maior que o máximo.",
        path: ["maxPrice"],
    })
    .refine(({ minArea, maxArea }) => isOrderedRange(minArea, maxArea), {
        error: "A área mínima não pode ser maior que a máxima.",
        path: ["maxArea"],
    })
    .refine(
        ({ checkIn, minPrice, maxPrice }) =>
            Boolean(checkIn) || (!minPrice && !maxPrice),
        {
            error: "Informe as datas da estadia para filtrar por preço.",
            path: ["checkIn"],
        },
    )
    .refine(hasValidLocation, {
        error: "Informe latitude, longitude e raio juntos.",
        path: ["radiusKm"],
    })
    .refine(({ sort, checkIn }) => !isPriceSort(sort) || Boolean(checkIn), {
        error: "Informe as datas da estadia para ordenar por preço.",
        path: ["checkIn"],
    })
    .refine(
        (query) => query.sort !== SEARCH_SORTS.DISTANCE || hasOrigin(query),
        {
            error: "Informe latitude e longitude para ordenar por distância.",
            path: ["lat"],
        },
    );
