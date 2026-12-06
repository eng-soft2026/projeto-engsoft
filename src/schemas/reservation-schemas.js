import { z } from "zod";
import { guestListSchema } from "./guest-schemas.js";

export const createReservationSchema = z.object(
    {
        holdId: z.uuid({ error: "Identificador de pré-reserva inválido." }),
        guests: guestListSchema,
    },
    { error: "Informe os dados da reserva." },
);
