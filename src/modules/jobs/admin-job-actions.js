import { AUDIT_REASON_MAX_LENGTH } from "../../constants/audit.js";

export const ADMIN_JOB_REASON_MAX_LENGTH = AUDIT_REASON_MAX_LENGTH;

export const ADMIN_JOB_FORBIDDEN_MESSAGE =
    "Você não tem permissão para reenfileirar jobs. Somente administradores podem fazer isso.";

const FORBIDDEN_STATUS = 403;

export function validateAdminJobReason(reason = "") {
    const trimmedReason = reason.trim();
    if (trimmedReason.length === 0) {
        return "Informe o motivo do reenfileiramento.";
    }
    if (trimmedReason.length > ADMIN_JOB_REASON_MAX_LENGTH) {
        return `O motivo deve ter no máximo ${ADMIN_JOB_REASON_MAX_LENGTH} caracteres.`;
    }
    return null;
}

export function buildAdminJobRequeueRequest(jobId, reason) {
    return {
        path: `/api/admin/jobs/${jobId}/requeue`,
        options: { method: "POST", body: { reason: reason.trim() } },
    };
}

export function isForbiddenError(error) {
    return error?.status === FORBIDDEN_STATUS;
}
