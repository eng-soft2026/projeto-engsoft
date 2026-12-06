import { z } from "zod";
import { RESERVATION_HOLD } from "../constants/reservation-hold.js";
import { RESERVATION_STATUSES } from "../constants/reservation-statuses.js";
import { RESERVATION_TABS } from "../modules/reservations/reservation-tabs.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { reasonSchema } from "./common-schemas.js";
import { guestListSchema } from "./guest-schemas.js";
import { paginationQuerySchema } from "./pagination.js";
import {
    countNights,
    createCalendarDateSchema,
    stayRoomIdsSchema,
} from "./reservation-hold-schemas.js";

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
    tab: z
        .enum(Object.values(RESERVATION_TABS), {
            error: "Aba de reservas inválida.",
        })
        .optional(),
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

const STAY_CHANGE_FIELDS = Object.freeze(["checkIn", "checkOut", "roomIds"]);

function addStayIssue(context, message, path) {
    context.addIssue({ code: "custom", message, path: [path] });
}

const CHANGE_RESERVATION_FIELDS = Object.freeze({
    checkIn: createCalendarDateSchema("check-in").optional(),
    checkOut: createCalendarDateSchema("check-out").optional(),
    roomIds: stayRoomIdsSchema.optional(),
    guests: guestListSchema,
});

function createChangeReservationSchema(fields) {
    return z
        .object(fields, { error: "Informe os dados da alteração." })
        .superRefine(refineStayChange);
}

function refineStayChange(input, context) {
    const missingFields = STAY_CHANGE_FIELDS.filter(
        (field) => input[field] === undefined,
    );
    if (missingFields.length === STAY_CHANGE_FIELDS.length) {
        return;
    }
    if (missingFields.length > 0) {
        missingFields.forEach((field) =>
            addStayIssue(
                context,
                "Para alterar a estadia, informe check-in, check-out e quartos.",
                field,
            ),
        );
        return;
    }
    if (input.checkOut <= input.checkIn) {
        addStayIssue(
            context,
            "A data de check-out deve ser posterior à de check-in.",
            "checkOut",
        );
        return;
    }
    if (countNights(input) > RESERVATION_HOLD.maxNights) {
        addStayIssue(
            context,
            `A estadia pode ter no máximo ${RESERVATION_HOLD.maxNights} noites.`,
            "checkOut",
        );
    }
}

export const changeReservationSchema = createChangeReservationSchema(
    CHANGE_RESERVATION_FIELDS,
);

export const adminChangeReservationSchema = createChangeReservationSchema({
    ...CHANGE_RESERVATION_FIELDS,
    reason: reasonSchema,
});
