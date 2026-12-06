import { z } from "zod";
import { RESERVATION_STATUSES } from "../constants/reservation-statuses.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { guestListSchema } from "./guest-schemas.js";
import { paginationQuerySchema } from "./pagination.js";

export const createReservationSchema = z.object(
    {
        holdId: z.uuid({ error: "Identificador de pré-reserva inválido." }),
        guests: guestListSchema,
    },
    { error: "Informe os dados da reserva." },
);

export const reservationParamsSchema = z.object(
    { id: z.uuid({ error: "Identificador de reserva inválido." }) },
    { error: "Identificador de reserva inválido." },
);

const reservationStatusFilterSchema = z
    .enum(Object.values(RESERVATION_STATUSES), {
        error: "Status de reserva inválido.",
    })
    .optional();

function createPeriodDateSchema(label) {
    return z
        .string({ error: `Informe a data ${label} do período.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data ${label} do período inválida. Use o formato AAAA-MM-DD.`,
        })
        .optional();
}

export const customerReservationListQuerySchema = paginationQuerySchema.extend({
    status: reservationStatusFilterSchema,
});

export const hotelReservationListQuerySchema = paginationQuerySchema
    .extend({
        status: reservationStatusFilterSchema,
        unitId: z
            .uuid({ error: "Identificador de unidade inválido." })
            .optional(),
        from: createPeriodDateSchema("inicial"),
        to: createPeriodDateSchema("final"),
    })
    .refine(({ from, to }) => Boolean(from) === Boolean(to), {
        error: "Informe as datas inicial e final do período.",
        path: ["to"],
    })
    .refine(({ from, to }) => !from || !to || from < to, {
        error: "A data final deve ser posterior à data inicial.",
        path: ["to"],
    });

export const cancelReservationRoomSchema = z.object(
    {
        reservationRoomId: z.uuid({
            error: "Identificador do quarto da reserva inválido.",
        }),
        reason: z
            .string({ error: "Informe o motivo do cancelamento." })
            .trim()
            .min(1, { error: "Informe o motivo do cancelamento." })
            .max(1000, {
                error: "O motivo deve ter no máximo 1000 caracteres.",
            }),
    },
    { error: "Informe os dados do cancelamento." },
);
