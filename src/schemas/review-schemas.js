import { z } from "zod";
import { MAX_REVIEW_MEDIA } from "../constants/media.js";
import {
    REVIEW_COMMENT_MAX_LENGTH,
    REVIEW_REPORT_REASON_MAX_LENGTH,
    REVIEW_REPORT_STATUSES,
    REVIEW_SCORE_MAX,
    REVIEW_SCORE_MIN,
} from "../constants/review.js";
import { reasonSchema } from "./common-schemas.js";

function createScoreSchema(label) {
    const message = `A nota de ${label} deve ser um número inteiro de ${REVIEW_SCORE_MIN} a ${REVIEW_SCORE_MAX}.`;
    return z
        .int({ error: message })
        .min(REVIEW_SCORE_MIN, { error: message })
        .max(REVIEW_SCORE_MAX, { error: message });
}

export const reviewScoresSchema = z.object(
    {
        cleanliness: createScoreSchema("limpeza"),
        location: createScoreSchema("localização"),
        service: createScoreSchema("atendimento"),
        comfort: createScoreSchema("conforto"),
        valueForMoney: createScoreSchema("custo-benefício"),
    },
    { error: "Informe as notas dos critérios." },
);

export const createReviewSchema = z.object(
    {
        reservationRoomId: z.uuid({
            error: "Identificador do quarto da reserva inválido.",
        }),
        overallScore: createScoreSchema("avaliação geral"),
        scores: reviewScoresSchema,
        comment: z
            .string({ error: "Informe o comentário da avaliação." })
            .trim()
            .min(1, { error: "Informe o comentário da avaliação." })
            .max(REVIEW_COMMENT_MAX_LENGTH, {
                error: `O comentário deve ter no máximo ${REVIEW_COMMENT_MAX_LENGTH} caracteres.`,
            }),
    },
    { error: "Informe os dados da avaliação." },
);

export const reviewParamsSchema = z.object({
    id: z.uuid({ error: "Identificador de avaliação inválido." }),
});

export const createReviewMediaSchema = z.object(
    { assetId: z.uuid({ error: "Identificador de mídia inválido." }) },
    { error: "Envie os dados da mídia." },
);

export const createReviewReplySchema = z.strictObject(
    {
        content: z
            .string({ error: "Informe o texto da resposta." })
            .trim()
            .min(1, { error: "Informe o texto da resposta." })
            .max(REVIEW_COMMENT_MAX_LENGTH, {
                error: `A resposta deve ter no máximo ${REVIEW_COMMENT_MAX_LENGTH} caracteres.`,
            }),
    },
    { error: "A resposta aceita somente texto." },
);

export const createReviewCommentSchema = z.strictObject(
    {
        content: z
            .string({ error: "Informe o texto do comentário." })
            .trim()
            .min(1, { error: "Informe o texto do comentário." })
            .max(REVIEW_COMMENT_MAX_LENGTH, {
                error: `O comentário deve ter no máximo ${REVIEW_COMMENT_MAX_LENGTH} caracteres.`,
            }),
        assetIds: z
            .array(z.uuid({ error: "Identificador de mídia inválido." }), {
                error: "Envie a lista de mídias.",
            })
            .max(MAX_REVIEW_MEDIA, {
                error: `O comentário pode ter no máximo ${MAX_REVIEW_MEDIA} mídias.`,
            })
            .refine((ids) => new Set(ids).size === ids.length, {
                error: "Não repita a mesma mídia.",
            })
            .default([]),
    },
    { error: "Envie os dados do comentário." },
);

export const createReviewReportSchema = z.strictObject(
    {
        reason: z
            .string({ error: "Informe o motivo da denúncia." })
            .trim()
            .min(1, { error: "Informe o motivo da denúncia." })
            .max(REVIEW_REPORT_REASON_MAX_LENGTH, {
                error: `O motivo deve ter no máximo ${REVIEW_REPORT_REASON_MAX_LENGTH} caracteres.`,
            }),
    },
    { error: "Informe somente o motivo da denúncia." },
);

export const listAdminReviewReportsQuerySchema = z.object(
    {
        status: z
            .enum(Object.values(REVIEW_REPORT_STATUSES), {
                error: "Status de denúncia inválido.",
            })
            .default(REVIEW_REPORT_STATUSES.PENDING),
    },
    { error: "Parâmetros de consulta inválidos." },
);

export const reviewReportParamsSchema = z.object(
    { id: z.uuid({ error: "Identificador de denúncia inválido." }) },
    { error: "Identificador de denúncia inválido." },
);

export const adminReviewReportActionSchema = z.object(
    { reason: reasonSchema },
    { error: "Envie o motivo da ação." },
);
