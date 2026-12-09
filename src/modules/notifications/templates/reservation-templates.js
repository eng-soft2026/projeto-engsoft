import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { isValidTimeOfDay } from "../../../utils/time-of-day.js";
import {
    buildReservationAction,
    buildReservationDetails,
    formatDateTime,
    reservationSummarySchema,
    textField,
} from "./email-fields.js";

const reservationDataSchema = z
    .object({ reservation: reservationSummarySchema })
    .strict();

export const reservationTemplates = Object.freeze({
    [EMAIL_TEMPLATES.RESERVATION_CREATED]: {
        dataSchema: reservationDataSchema.extend({
            holdExpiresAt: z.iso.datetime(),
        }),
        resolveExpiresAt: (data) => data.holdExpiresAt,
        build: ({ reservation, holdExpiresAt }, { buildUrl }) => ({
            subject: `Reserva ${reservation.code} criada`,
            title: "Sua reserva foi criada",
            body: [
                `Conclua o pagamento até ${formatDateTime(holdExpiresAt)} para garantir a reserva.`,
            ],
            details: buildReservationDetails(reservation),
            action: buildReservationAction(reservation.id, buildUrl),
            notes: ["Sem o pagamento no prazo, a reserva é cancelada."],
        }),
    },

    [EMAIL_TEMPLATES.RESERVATION_CONFIRMED]: {
        dataSchema: reservationDataSchema,
        build: ({ reservation }, { buildUrl }) => ({
            subject: `Reserva ${reservation.code} confirmada`,
            title: "Sua reserva está confirmada",
            body: [
                "Tudo certo para a sua hospedagem. Confira os dados abaixo.",
            ],
            details: buildReservationDetails(reservation),
            action: buildReservationAction(reservation.id, buildUrl),
        }),
    },

    [EMAIL_TEMPLATES.RESERVATION_CHANGED]: {
        dataSchema: reservationDataSchema,
        build: ({ reservation }, { buildUrl }) => ({
            subject: `Reserva ${reservation.code} alterada`,
            title: "Sua reserva foi alterada",
            body: ["Confira abaixo como a reserva ficou depois da alteração."],
            details: buildReservationDetails(reservation),
            action: buildReservationAction(reservation.id, buildUrl),
        }),
    },

    [EMAIL_TEMPLATES.RESERVATION_CANCELLED]: {
        dataSchema: reservationDataSchema.extend({
            reason: textField.nullish(),
        }),
        build: ({ reservation, reason }, { buildUrl }) => ({
            subject: `Reserva ${reservation.code} cancelada`,
            title: "Sua reserva foi cancelada",
            body: ["O cancelamento da reserva abaixo foi registrado."],
            details: [
                ...buildReservationDetails(reservation),
                ...(reason ? [{ label: "Motivo", value: reason }] : []),
            ],
            action: buildReservationAction(reservation.id, buildUrl),
            notes: [
                "Se houver valor a reembolsar, você receberá outro e-mail com os detalhes.",
            ],
        }),
    },

    [EMAIL_TEMPLATES.CHECKIN_REMINDER]: {
        dataSchema: reservationDataSchema.extend({
            checkInTime: z.string().refine(isValidTimeOfDay),
            address: textField,
        }),
        build: ({ reservation, checkInTime, address }, { buildUrl }) => ({
            subject: `Seu check-in está chegando: ${reservation.hotelName}`,
            title: "Seu check-in está chegando",
            body: [
                "Falta pouco para a sua hospedagem. Confira os dados abaixo.",
            ],
            details: [
                ...buildReservationDetails(reservation),
                {
                    label: "Horário de check-in",
                    value: `a partir de ${checkInTime}`,
                },
                { label: "Endereço", value: address },
            ],
            action: buildReservationAction(reservation.id, buildUrl),
        }),
    },
});
