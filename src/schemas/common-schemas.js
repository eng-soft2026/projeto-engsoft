import { z } from "zod";
import { AUDIT_REASON_MAX_LENGTH } from "../constants/audit.js";
import { ERROR_CODES } from "../lib/errors.js";
import { isValidCpf, normalizeCpf } from "../utils/cpf.js";

const EMAIL_MAX_LENGTH = 254;

export const emailSchema = z
    .string({ error: "Informe o e-mail." })
    .trim()
    .toLowerCase()
    .pipe(
        z.email({ error: "Informe um e-mail válido." }).max(EMAIL_MAX_LENGTH, {
            error: `O e-mail deve ter no máximo ${EMAIL_MAX_LENGTH} caracteres.`,
        }),
    );

export const cpfSchema = z
    .string({ error: "Informe o CPF." })
    .trim()
    .refine(isValidCpf, {
        error: "CPF inválido.",
        params: { errorCode: ERROR_CODES.INVALID_CPF },
    })
    .transform(normalizeCpf);

export const reasonSchema = z
    .string({ error: "Informe o motivo da ação." })
    .trim()
    .min(1, { error: "Informe o motivo da ação." })
    .max(AUDIT_REASON_MAX_LENGTH, {
        error: `O motivo deve ter no máximo ${AUDIT_REASON_MAX_LENGTH} caracteres.`,
    });
