import { z } from "zod";
import { MAX_ROOM_TYPE_GUESTS } from "../constants/room.js";
import { BRAZILIAN_STATES } from "../constants/unit.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";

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
    });
