import { z } from "zod";
import { RESERVATION_HOLD } from "../constants/reservation-hold.js";
import {
    calendarDateToDate,
    isValidCalendarDate,
} from "../utils/calendar-date.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function createCalendarDateSchema(label) {
    return z
        .string({ error: `Informe a data de ${label}.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data de ${label} inválida. Use o formato AAAA-MM-DD.`,
        });
}

function countNights({ checkIn, checkOut }) {
    return (
        (calendarDateToDate(checkOut) - calendarDateToDate(checkIn)) /
        MS_PER_DAY
    );
}

export const createReservationHoldSchema = z
    .object(
        {
            roomIds: z
                .array(z.uuid({ error: "Identificador de quarto inválido." }), {
                    error: "Informe os quartos.",
                })
                .min(1, { error: "Selecione ao menos um quarto." })
                .max(RESERVATION_HOLD.maxRooms, {
                    error: `Selecione no máximo ${RESERVATION_HOLD.maxRooms} quartos.`,
                }),
            checkIn: createCalendarDateSchema("check-in"),
            checkOut: createCalendarDateSchema("check-out"),
        },
        { error: "Informe os dados da reserva." },
    )
    .refine(({ checkIn, checkOut }) => checkOut > checkIn, {
        error: "A data de check-out deve ser posterior à de check-in.",
        path: ["checkOut"],
    })
    .refine((stay) => countNights(stay) <= RESERVATION_HOLD.maxNights, {
        error: `A estadia pode ter no máximo ${RESERVATION_HOLD.maxNights} noites.`,
        path: ["checkOut"],
    });

export const reservationHoldParamsSchema = z.object({
    id: z.uuid({ error: "Identificador de pré-reserva inválido." }),
});
