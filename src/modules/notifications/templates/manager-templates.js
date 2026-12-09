import { z } from "zod";
import { EMAIL_TEMPLATES } from "../../../constants/email.js";
import { textField } from "./email-fields.js";

const MANAGER_HOME_PATH = "/manager";
const MANAGER_PATH_PATTERN = /^\/manager(?:[/?]\S*)?$/;

const detailSchema = z.object({ label: textField, value: textField }).strict();

export const managerTemplates = Object.freeze({
    [EMAIL_TEMPLATES.MANAGER_ALERT]: {
        dataSchema: z
            .object({
                title: textField,
                message: textField,
                details: z.array(detailSchema).optional(),
                path: z.string().regex(MANAGER_PATH_PATTERN).optional(),
            })
            .strict(),
        build: (
            { title, message, details, path = MANAGER_HOME_PATH },
            { buildUrl },
        ) => ({
            subject: title,
            title,
            body: [message],
            details,
            action: { label: "Abrir painel do gestor", url: buildUrl(path) },
        }),
    },
});
