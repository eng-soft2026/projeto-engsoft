import { z } from "zod";
import { MAX_ROOM_TYPE_GUESTS } from "../../constants/room.js";
import {
    MAX_SEARCH_ROOMS,
    MAX_SEARCH_TEXT_LENGTH,
} from "../../constants/search.js";
import { BUSINESS_TIME_ZONE } from "../../constants/time-zone.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
    isValidCalendarDate,
} from "../../utils/calendar-date.js";

export const MAX_BOOKING_ADVANCE_YEARS = 1;

export const SEARCH_FORM_DEFAULT_VALUES = Object.freeze({
    destination: "",
    checkIn: "",
    checkOut: "",
    adults: 2,
    children: 0,
    rooms: 1,
});

function addYears(calendarDate, years) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCFullYear(date.getUTCFullYear() + years);
    return dateToCalendarDate(date);
}

function createDateSchema(label) {
    return z
        .string()
        .trim()
        .refine((value) => value === "" || isValidCalendarDate(value), {
            error: `Data de ${label} inválida.`,
        });
}

function createCountSchema(label, { min, max }) {
    const message = `Informe um número inteiro válido de ${label}.`;
    return z.coerce
        .number({ error: message })
        .int({ error: message })
        .min(min, { error: `Informe no mínimo ${min} ${label}.` })
        .max(max, { error: `Informe no máximo ${max} ${label}.` });
}

function addIssue(context, path, message) {
    context.addIssue({ code: "custom", path: [path], message });
}

function checkStayDates({ checkIn, checkOut }, context, today) {
    if (!checkIn !== !checkOut) {
        addIssue(
            context,
            checkIn ? "checkOut" : "checkIn",
            "Informe as datas de check-in e check-out juntas.",
        );
        return;
    }
    if (!checkIn) {
        return;
    }
    if (checkIn < today) {
        addIssue(
            context,
            "checkIn",
            "A data de check-in não pode estar no passado.",
        );
    }
    if (checkIn > addYears(today, MAX_BOOKING_ADVANCE_YEARS)) {
        addIssue(
            context,
            "checkIn",
            "A data de check-in deve ser de no máximo 1 ano a partir de hoje.",
        );
    }
    if (checkOut <= checkIn) {
        addIssue(
            context,
            "checkOut",
            "A data de check-out deve ser posterior à de check-in.",
        );
    }
}

export function createSearchFormSchema({ now = () => new Date() } = {}) {
    return z
        .object({
            destination: z
                .string()
                .trim()
                .max(MAX_SEARCH_TEXT_LENGTH, {
                    error: `O destino deve ter no máximo ${MAX_SEARCH_TEXT_LENGTH} caracteres.`,
                }),
            checkIn: createDateSchema("check-in"),
            checkOut: createDateSchema("check-out"),
            adults: createCountSchema("adultos", {
                min: 1,
                max: MAX_ROOM_TYPE_GUESTS,
            }),
            children: createCountSchema("crianças", {
                min: 0,
                max: MAX_ROOM_TYPE_GUESTS,
            }),
            rooms: createCountSchema("quartos", {
                min: 1,
                max: MAX_SEARCH_ROOMS,
            }),
        })
        .superRefine((values, context) => {
            const today = getCalendarDateInTimeZone(now(), BUSINESS_TIME_ZONE);
            checkStayDates(values, context, today);
            if (values.adults + values.children < values.rooms) {
                addIssue(
                    context,
                    "rooms",
                    "Informe ao menos um hóspede por quarto.",
                );
            }
        });
}

export const searchFormSchema = createSearchFormSchema();
