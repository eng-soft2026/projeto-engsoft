import { z } from "zod";
import { GUEST } from "../constants/guest.js";
import { isValidCalendarDate } from "../utils/calendar-date.js";
import { cpfSchema } from "./common-schemas.js";

export const guestSchema = z.object(
    {
        roomId: z.uuid({ error: "Informe um quarto válido para o hóspede." }),
        fullName: z
            .string({ error: "Informe o nome completo do hóspede." })
            .trim()
            .min(GUEST.nameMinLength, {
                error: `O nome do hóspede deve ter pelo menos ${GUEST.nameMinLength} caracteres.`,
            })
            .max(GUEST.nameMaxLength, {
                error: `O nome do hóspede deve ter no máximo ${GUEST.nameMaxLength} caracteres.`,
            }),
        cpf: cpfSchema,
        birthDate: z
            .string({ error: "Informe a data de nascimento do hóspede." })
            .trim()
            .refine(isValidCalendarDate, {
                error: "Data de nascimento inválida. Use o formato AAAA-MM-DD.",
            }),
    },
    { error: "Informe os dados do hóspede." },
);

export const guestListSchema = z
    .array(guestSchema, { error: "Informe os hóspedes." })
    .min(1, { error: "Informe ao menos um hóspede." })
    .max(GUEST.maxPerReservation, {
        error: `Informe no máximo ${GUEST.maxPerReservation} hóspedes.`,
    })
    .superRefine((guests, context) => {
        const seenCpfs = new Set();
        guests.forEach((guest, index) => {
            if (typeof guest?.cpf !== "string") {
                return;
            }
            if (seenCpfs.has(guest.cpf)) {
                context.addIssue({
                    code: "custom",
                    message: "Este CPF já foi informado para outro hóspede.",
                    path: [index, "cpf"],
                });
                return;
            }
            seenCpfs.add(guest.cpf);
        });
    });
