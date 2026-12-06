import { z } from "zod";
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
