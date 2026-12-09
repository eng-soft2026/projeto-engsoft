import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../../constants/audit.js";
import { BUSINESS_TIME_ZONE } from "../../constants/time-zone.js";

const AUDIT_ACTION_LABELS = Object.freeze({
    [AUDIT_ACTIONS.CREATE]: "Criação",
    [AUDIT_ACTIONS.UPDATE]: "Alteração",
    [AUDIT_ACTIONS.DELETE]: "Exclusão",
    [AUDIT_ACTIONS.BLOCK]: "Bloqueio",
    [AUDIT_ACTIONS.APPROVE]: "Aprovação",
    [AUDIT_ACTIONS.CANCEL]: "Cancelamento",
    [AUDIT_ACTIONS.REFUND]: "Reembolso",
    [AUDIT_ACTIONS.PRICE_CHANGE]: "Alteração de preço",
    [AUDIT_ACTIONS.AVAILABILITY_CHANGE]: "Alteração de disponibilidade",
    [AUDIT_ACTIONS.REQUEST_CHANGES]: "Solicitação de correções",
    [AUDIT_ACTIONS.UNBLOCK]: "Desbloqueio",
    [AUDIT_ACTIONS.HIDE_REVIEW]: "Ocultação de avaliação",
    [AUDIT_ACTIONS.REJECT_REPORT]: "Rejeição de denúncia",
    [AUDIT_ACTIONS.RELOCATE]: "Realocação",
    [AUDIT_ACTIONS.DEACTIVATE]: "Desativação",
    [AUDIT_ACTIONS.REACTIVATE]: "Reativação",
    [AUDIT_ACTIONS.REQUEUE]: "Reenfileiramento",
});

const AUDIT_ENTITY_LABELS = Object.freeze({
    [AUDIT_ENTITY_TYPES.HOTEL]: "Hotel",
    [AUDIT_ENTITY_TYPES.USER]: "Usuário",
    [AUDIT_ENTITY_TYPES.RESERVATION]: "Reserva",
    [AUDIT_ENTITY_TYPES.REVIEW_REPORT]: "Denúncia de avaliação",
    [AUDIT_ENTITY_TYPES.PROMOTION]: "Promoção",
    [AUDIT_ENTITY_TYPES.JOB_EXECUTION]: "Job",
});

const AUDIT_RESULT_LABELS = Object.freeze({
    [AUDIT_RESULTS.SUCCESS]: "Sucesso",
    [AUDIT_RESULTS.FAILURE]: "Falha",
});

const AUDIT_DATE_TIME_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: BUSINESS_TIME_ZONE,
});

function toOptions(labels) {
    return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

export const AUDIT_ACTION_OPTIONS = Object.freeze(
    toOptions(AUDIT_ACTION_LABELS),
);
export const AUDIT_ENTITY_OPTIONS = Object.freeze(
    toOptions(AUDIT_ENTITY_LABELS),
);
export const AUDIT_RESULT_OPTIONS = Object.freeze(
    toOptions(AUDIT_RESULT_LABELS),
);

export function getAuditActionLabel(action) {
    return AUDIT_ACTION_LABELS[action] ?? action;
}

export function getAuditEntityLabel(entityType) {
    return AUDIT_ENTITY_LABELS[entityType] ?? entityType;
}

export function getAuditResultLabel(result) {
    return AUDIT_RESULT_LABELS[result] ?? result;
}

export function getAuditResultTone(result) {
    return result === AUDIT_RESULTS.FAILURE ? "danger" : "success";
}

export function formatAuditDateTime(value) {
    return AUDIT_DATE_TIME_FORMAT.format(new Date(value));
}
