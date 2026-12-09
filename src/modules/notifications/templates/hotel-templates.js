import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { buildReservationAction, textField } from "./email-fields.js";

const hotelDataSchema = z
    .object({ hotelId: z.uuid(), hotelName: textField })
    .strict();

function buildHotelAction(hotelId, buildUrl) {
    return { label: "Ver hotel", url: buildUrl(`/manager/hotels/${hotelId}`) };
}

export const hotelTemplates = Object.freeze({
    [EMAIL_TEMPLATES.REVIEW_REPLIED]: {
        dataSchema: z
            .object({
                reservationId: z.uuid(),
                hotelName: textField,
                reply: textField,
            })
            .strict(),
        build: ({ reservationId, hotelName, reply }, { buildUrl }) => ({
            subject: `${hotelName} respondeu à sua avaliação`,
            title: "Sua avaliação recebeu uma resposta",
            body: ["O hotel respondeu à avaliação que você publicou."],
            details: [
                { label: "Hotel", value: hotelName },
                { label: "Resposta", value: reply },
            ],
            action: buildReservationAction(reservationId, buildUrl),
        }),
    },

    [EMAIL_TEMPLATES.HOTEL_APPROVED]: {
        dataSchema: hotelDataSchema,
        build: ({ hotelId, hotelName }, { buildUrl }) => ({
            subject: `${hotelName} foi aprovado`,
            title: "Seu hotel foi aprovado",
            body: ["O hotel foi publicado e já pode receber reservas."],
            details: [{ label: "Hotel", value: hotelName }],
            action: buildHotelAction(hotelId, buildUrl),
        }),
    },

    [EMAIL_TEMPLATES.HOTEL_BLOCKED]: {
        dataSchema: hotelDataSchema.extend({ reason: textField }),
        build: ({ hotelId, hotelName, reason }, { buildUrl }) => ({
            subject: `${hotelName} foi bloqueado`,
            title: "Seu hotel foi bloqueado",
            body: [
                "A administração bloqueou o hotel. Ele não aparece nas buscas nem recebe novas reservas enquanto estiver bloqueado.",
            ],
            details: [
                { label: "Hotel", value: hotelName },
                { label: "Motivo", value: reason },
            ],
            action: buildHotelAction(hotelId, buildUrl),
        }),
    },
});
