import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { formatDateTime, textField } from "./email-fields.js";
import { PLATFORM_NAME } from "./email-layout.js";

export const accountTemplates = Object.freeze({
    [EMAIL_TEMPLATES.WELCOME]: {
        dataSchema: z.object({}).strict(),
        build: (data, { buildUrl }) => ({
            subject: `Boas-vindas à ${PLATFORM_NAME}`,
            title: "Sua conta foi criada",
            body: [
                "Seu cadastro foi concluído e você já pode entrar na plataforma.",
            ],
            action: { label: "Entrar", url: buildUrl("/login") },
        }),
    },

    [EMAIL_TEMPLATES.PASSWORD_RESET]: {
        dataSchema: z
            .object({ token: textField, expiresAt: z.iso.datetime() })
            .strict(),
        resolveExpiresAt: (data) => data.expiresAt,
        build: ({ token, expiresAt }, { buildUrl }) => ({
            subject: "Recuperação de senha",
            title: "Redefina sua senha",
            body: [
                "Recebemos um pedido para redefinir a senha da sua conta. Use o link abaixo para criar uma nova.",
            ],
            action: {
                label: "Redefinir senha",
                url: buildUrl(
                    `/reset-password?${new URLSearchParams({ token })}`,
                ),
            },
            notes: [
                `O link só pode ser usado uma vez e vale até ${formatDateTime(expiresAt)}.`,
                "Se você não fez este pedido, ignore este e-mail: sua senha continua a mesma.",
            ],
        }),
    },
});
