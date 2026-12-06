import { z } from "zod";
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

function toGuestDefaults(guest) {
    return {
        ...EMPTY_GUEST,
        fullName: guest.fullName,
        birthDate: guest.birthDate,
    };
}

export function buildChangeDefaultValues({ rooms, checkIn, checkOut }) {
    return {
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

export function createChangeFormSchema(mode, rooms) {
    const guestsSchema = createCheckoutGuestsFormSchema(rooms);
    if (mode === RESERVATION_CHANGE_MODES.STAY) {
        return z.intersection(guestsSchema, stayDatesSchema);
    }
    return guestsSchema;
}

export function toChangePayload(mode, values) {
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
