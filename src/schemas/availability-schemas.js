import { z } from "zod";
import {
    MAX_ROOM_TYPE_GUESTS,
    MIN_ROOM_TYPE_GUESTS,
} from "../constants/room.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";

const GUESTS_MESSAGE = "Informe um número inteiro válido de hóspedes.";

function createCalendarDateSchema(label) {
    return z
        .string({ error: `Informe a data de ${label}.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data de ${label} inválida. Use o formato AAAA-MM-DD.`,
        });
}

const guestsSchema = z
    .union([z.string(), z.number()], { error: GUESTS_MESSAGE })
    .pipe(
        z.coerce
            .number({ error: GUESTS_MESSAGE })
            .int({ error: GUESTS_MESSAGE })
            .min(MIN_ROOM_TYPE_GUESTS, {
                error: `Informe no mínimo ${MIN_ROOM_TYPE_GUESTS} hóspede.`,
            })
            .max(MAX_ROOM_TYPE_GUESTS, {
                error: `Informe no máximo ${MAX_ROOM_TYPE_GUESTS} hóspedes.`,
            }),
    )
    .default(MIN_ROOM_TYPE_GUESTS);

export const availabilityQuerySchema = z
    .object(
        {
            unitId: z.uuid({ error: "Identificador de unidade inválido." }),
            checkIn: createCalendarDateSchema("check-in"),
            checkOut: createCalendarDateSchema("check-out"),
            guests: guestsSchema,
        },
        { error: "Informe os dados da consulta." },
    )
    .refine(({ checkIn, checkOut }) => checkOut > checkIn, {
        error: "A data de check-out deve ser posterior à de check-in.",
        path: ["checkOut"],
    });
