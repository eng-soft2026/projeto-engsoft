import { z } from "zod";
import { BUSINESS_TIME_ZONE } from "../../../constants/time-zone.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { createDecimalPattern, toDecimalString } from "../../../utils/money.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

const AMOUNT_MAX_INTEGER_DIGITS = 10;

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
    timeZone: BUSINESS_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
});

export const textField = z.string().trim().min(1);

export const amountField = z
    .string()
    .regex(createDecimalPattern(AMOUNT_MAX_INTEGER_DIGITS));

export const reservationSummarySchema = z
    .object({
        id: z.uuid(),
        code: textField,
        hotelName: textField,
        checkIn: z.iso.date(),
        checkOut: z.iso.date(),
        totalPrice: amountField,
    })
    .strict();

export function formatAmount(amount) {
    return formatPrice(toDecimalString(amount));
}

export function formatDateTime(isoDateTime) {
    return `${DATE_TIME_FORMATTER.format(new Date(isoDateTime))} (horário de Brasília)`;
}

export function buildReservationDetails(reservation) {
    return [
        { label: "Reserva", value: reservation.code },
        { label: "Hotel", value: reservation.hotelName },
        { label: "Check-in", value: formatCalendarDate(reservation.checkIn) },
        { label: "Check-out", value: formatCalendarDate(reservation.checkOut) },
        { label: "Total", value: formatAmount(reservation.totalPrice) },
    ];
}

export function buildReservationAction(reservationId, buildUrl) {
    return {
        label: "Ver reserva",
        url: buildUrl(`/reservations/${reservationId}`),
    };
}
