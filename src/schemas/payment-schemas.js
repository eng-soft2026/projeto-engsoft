import { z } from "zod";
import {
    MAX_INSTALLMENTS,
    MIN_INSTALLMENTS,
    PAYMENT_METHODS,
} from "../constants/payment.js";

const INSTALLMENTS_MESSAGE = `O número de parcelas deve ser inteiro, de ${MIN_INSTALLMENTS} a ${MAX_INSTALLMENTS}.`;

export const createPaymentIntentSchema = z.object(
    {
        reservationId: z.uuid({ error: "Identificador de reserva inválido." }),
        method: z.enum(Object.values(PAYMENT_METHODS), {
            error: "Forma de pagamento inválida.",
        }),
        installments: z
            .int({ error: INSTALLMENTS_MESSAGE })
            .min(MIN_INSTALLMENTS, { error: INSTALLMENTS_MESSAGE })
            .max(MAX_INSTALLMENTS, { error: INSTALLMENTS_MESSAGE })
            .default(MIN_INSTALLMENTS),
    },
    { error: "Informe os dados do pagamento." },
);
