import { AUDIT_REASON_MAX_LENGTH } from "../../constants/audit.js";

export const ADMIN_USER_REASON_MAX_LENGTH = AUDIT_REASON_MAX_LENGTH;

export const SELF_DEACTIVATION_MESSAGE =
    "Você não pode desativar a sua própria conta.";

export const ADMIN_USER_ACTIONS = Object.freeze({
    DEACTIVATE: Object.freeze({
        action: "DEACTIVATE",
        path: "deactivate",
        label: "Desativar",
        title: "Desativar o usuário?",
        description:
            "O usuário deixa de conseguir entrar na plataforma. O motivo vai para o log de auditoria.",
        confirmLabel: "Desativar usuário",
        successMessage: "Usuário desativado.",
        variant: "danger",
    }),
    REACTIVATE: Object.freeze({
        action: "REACTIVATE",
        path: "reactivate",
        label: "Reativar",
        title: "Reativar o usuário?",
        description:
            "O usuário volta a conseguir entrar na plataforma. O motivo vai para o log de auditoria.",
        confirmLabel: "Reativar usuário",
        successMessage: "Usuário reativado.",
        variant: "primary",
    }),
});

export function getAdminUserAction(user) {
    return user.isActive
        ? ADMIN_USER_ACTIONS.DEACTIVATE
        : ADMIN_USER_ACTIONS.REACTIVATE;
}

export function isSelfDeactivation(user, currentUserId) {
    return user.isActive && user.id === currentUserId;
}

export function validateAdminUserReason(reason = "") {
    const trimmedReason = reason.trim();
    if (trimmedReason.length === 0) {
        return "Informe o motivo da ação.";
    }
    if (trimmedReason.length > ADMIN_USER_REASON_MAX_LENGTH) {
        return `O motivo deve ter no máximo ${ADMIN_USER_REASON_MAX_LENGTH} caracteres.`;
    }
    return null;
}

export function buildAdminUserActionRequest(userId, adminAction, reason) {
    return {
        path: `/api/admin/users/${userId}/${adminAction.path}`,
        options: { method: "POST", body: { reason: reason.trim() } },
    };
}
