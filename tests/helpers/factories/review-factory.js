import { randomUUID } from "node:crypto";

export function buildReviewInput(overrides = {}) {
    return {
        reservationRoomId: randomUUID(),
        overallScore: 5,
        scores: {
            cleanliness: 5,
            location: 4,
            service: 5,
            comfort: 4,
            valueForMoney: 3,
        },
        comment: "Estadia muito agradável.",
        ...overrides,
    };
}

export function buildReviewCommentInput(overrides = {}) {
    return {
        content: "Voltei ao hotel e a experiência continuou ótima.",
        assetIds: [],
        ...overrides,
    };
}

export function buildReviewReplyInput(overrides = {}) {
    return {
        content: "Obrigado pela visita! Esperamos você de volta.",
        ...overrides,
    };
}

export function buildReviewReportInput(overrides = {}) {
    return {
        reason: "A avaliação usa linguagem ofensiva contra a equipe.",
        ...overrides,
    };
}
