import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { textField } from "./email-fields.js";

const ADMIN_HOME_PATH = "/admin";
const ADMIN_PATH_PATTERN = /^\/admin(?:[/?]\S*)?$/;

const detailSchema = z.object({ label: textField, value: textField }).strict();

export const adminTemplates = Object.freeze({
    [EMAIL_TEMPLATES.ADMIN_ALERT]: {
        dataSchema: z
            .object({
                title: textField,
                message: textField,
                details: z.array(detailSchema).optional(),
                path: z.string().regex(ADMIN_PATH_PATTERN).optional(),
            })
            .strict(),
        build: (
            { title, message, details, path = ADMIN_HOME_PATH },
            { buildUrl },
        ) => ({
            subject: `Alerta administrativo: ${title}`,
            title,
            body: [message],
            details,
            action: { label: "Abrir painel", url: buildUrl(path) },
        }),
    },
});
