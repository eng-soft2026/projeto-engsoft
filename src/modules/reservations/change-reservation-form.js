import { z } from "zod";
import { AUDIT_REASON_MAX_LENGTH } from "../../constants/audit.js";
import { isValidCalendarDate } from "../../utils/calendar-date.js";
import {
    createCheckoutGuestsFormSchema,
    EMPTY_GUEST,
    toReservationGuests,
} from "../checkout/checkout-guests-form.js";

export const RESERVATION_CHANGE_MODES = Object.freeze({
    GUESTS: "GUESTS",
    STAY: "STAY",
});

function createDateFieldSchema(label) {
    return z
        .string()
        .refine(isValidCalendarDate, { error: `Informe a data de ${label}.` });
}

const stayDatesSchema = z
    .object({
        checkIn: createDateFieldSchema("check-in"),
        checkOut: createDateFieldSchema("check-out"),
    })
    .refine((dates) => dates.checkOut > dates.checkIn, {
        error: "A data de check-out deve ser posterior à de check-in.",
        path: ["checkOut"],
    });

const changeReasonSchema = z.object({
    reason: z
        .string()
        .trim()
        .min(1, { error: "Informe o motivo da alteração." })
        .max(AUDIT_REASON_MAX_LENGTH, {
            error: `O motivo deve ter no máximo ${AUDIT_REASON_MAX_LENGTH} caracteres.`,
        }),
});

function toGuestDefaults(guest) {
    return {
        ...EMPTY_GUEST,
        fullName: guest.fullName,
        birthDate: guest.birthDate,
    };
}

export function buildChangeDefaultValues({
    rooms,
    checkIn,
    checkOut,
    isReasonRequired = false,
}) {
    return {
        ...(isReasonRequired ? { reason: "" } : {}),
        checkIn,
        checkOut,
        rooms: rooms.map((room) => ({
            roomId: room.id,
            guests:
                room.guests.length > 0
                    ? room.guests.map(toGuestDefaults)
                    : [{ ...EMPTY_GUEST }],
        })),
    };
}

function createModeSchema(mode, rooms) {
    const guestsSchema = createCheckoutGuestsFormSchema(rooms);
    if (mode === RESERVATION_CHANGE_MODES.STAY) {
        return z.intersection(guestsSchema, stayDatesSchema);
    }
    return guestsSchema;
}

export function createChangeFormSchema(
    mode,
    rooms,
    { isReasonRequired = false } = {},
) {
    const schema = createModeSchema(mode, rooms);
    if (!isReasonRequired) {
        return schema;
    }
    return z.intersection(schema, changeReasonSchema);
}

function buildModePayload(mode, values) {
    const guests = toReservationGuests(values);
    if (mode !== RESERVATION_CHANGE_MODES.STAY) {
        return { guests };
    }
    return {
        checkIn: values.checkIn,
        checkOut: values.checkOut,
        roomIds: values.rooms.map((room) => room.roomId),
        guests,
    };
}

export function toChangePayload(
    mode,
    values,
    { isReasonRequired = false } = {},
) {
    const payload = buildModePayload(mode, values);
    if (!isReasonRequired) {
        return payload;
    }
    return { ...payload, reason: values.reason.trim() };
}
