import { AUDIT_REASON_MAX_LENGTH } from "../../constants/audit.js";

export const ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH = AUDIT_REASON_MAX_LENGTH;

export const ADMIN_REVIEW_REPORT_ACTIONS = Object.freeze({
    HIDE: Object.freeze({
        path: "accept",
        label: "Ocultar avaliação",
        title: "Ocultar a avaliação?",
        description:
            "A denúncia é aceita e a avaliação sai da página pública e das notas do hotel. As outras denúncias pendentes dela também são aceitas. O motivo vai para o log de auditoria.",
        confirmLabel: "Ocultar avaliação",
        successMessage: "Avaliação ocultada.",
        variant: "danger",
    }),
    KEEP: Object.freeze({
        path: "reject",
        label: "Manter avaliação",
        title: "Manter a avaliação?",
        description:
            "A denúncia é rejeitada e a avaliação continua pública. O motivo vai para o log de auditoria.",
        confirmLabel: "Manter avaliação",
        successMessage: "Denúncia rejeitada. A avaliação foi mantida.",
        variant: "secondary",
    }),
});

export function validateAdminReviewReportReason(reason = "") {
    const trimmedReason = reason.trim();
    if (trimmedReason.length === 0) {
        return "Informe o motivo da decisão.";
    }
    if (trimmedReason.length > ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH) {
        return `O motivo deve ter no máximo ${ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH} caracteres.`;
    }
    return null;
}

export function buildAdminReviewReportActionRequest(
    reportId,
    reportAction,
    reason,
) {
    return {
        path: `/api/admin/review-reports/${reportId}/${reportAction.path}`,
        options: { method: "POST", body: { reason: reason.trim() } },
    };
}
