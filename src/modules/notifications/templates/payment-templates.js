import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { RefundStatus } from "../../../generated/prisma/enums.ts";
import {
    amountField,
    buildReservationAction,
    formatAmount,
    textField,
} from "./email-fields.js";

const REFUND_MESSAGES = Object.freeze({
    [RefundStatus.REQUESTED]: {
        subject: "Reembolso solicitado",
        title: "Seu reembolso foi solicitado",
        body: "Registramos o pedido de reembolso e avisaremos quando ele for concluído.",
    },
    [RefundStatus.COMPLETED]: {
        subject: "Reembolso concluído",
        title: "Seu reembolso foi concluído",
        body: "O valor foi devolvido. O prazo para ele aparecer na sua conta ou fatura depende do banco.",
    },
    [RefundStatus.FAILED]: {
        subject: "Reembolso não concluído",
        title: "Não foi possível concluir seu reembolso",
        body: "O reembolso não pôde ser concluído. Acompanhe a situação na página da reserva.",
    },
});

const paymentDataSchema = z
    .object({
        reservationId: z.uuid(),
        reservationCode: textField,
        amount: amountField,
    })
    .strict();

function buildPaymentDetails({ reservationCode, amount }) {
    return [
        { label: "Reserva", value: reservationCode },
        { label: "Valor", value: formatAmount(amount) },
    ];
}

export const paymentTemplates = Object.freeze({
    [EMAIL_TEMPLATES.PAYMENT_CONFIRMED]: {
        dataSchema: paymentDataSchema,
        build: (data, { buildUrl }) => ({
            subject: `Pagamento da reserva ${data.reservationCode} confirmado`,
            title: "Pagamento confirmado",
            body: ["Recebemos o pagamento da sua reserva."],
            details: buildPaymentDetails(data),
            action: buildReservationAction(data.reservationId, buildUrl),
        }),
    },

    [EMAIL_TEMPLATES.PAYMENT_DECLINED]: {
        dataSchema: paymentDataSchema,
        build: (data, { buildUrl }) => ({
            subject: `Pagamento da reserva ${data.reservationCode} recusado`,
            title: "Pagamento recusado",
            body: [
                "O pagamento da sua reserva não foi aprovado. Você pode tentar de novo enquanto o prazo da reserva não terminar.",
            ],
            details: buildPaymentDetails(data),
            action: buildReservationAction(data.reservationId, buildUrl),
            notes: ["A recusa não aumenta o prazo para pagar."],
        }),
    },

    [EMAIL_TEMPLATES.REFUND_UPDATED]: {
        dataSchema: paymentDataSchema.extend({
            status: z.enum(Object.keys(REFUND_MESSAGES)),
        }),
        build: (data, { buildUrl }) => {
            const message = REFUND_MESSAGES[data.status];
            return {
                subject: `${message.subject}: reserva ${data.reservationCode}`,
                title: message.title,
                body: [message.body],
                details: buildPaymentDetails(data),
                action: buildReservationAction(data.reservationId, buildUrl),
            };
        },
    },
});
