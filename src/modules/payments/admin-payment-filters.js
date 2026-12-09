import {
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    REFUND_STATUSES,
} from "../../constants/payment.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const ADMIN_PAYMENTS_PATH = "/admin/payments";

export const ADMIN_REFUNDS_PATH = "/admin/refunds";

const PAYMENT_STATUS_LABELS = Object.freeze({
    [PAYMENT_STATUSES.PENDING]: "Pendente",
    [PAYMENT_STATUSES.PROCESSING]: "Em processamento",
    [PAYMENT_STATUSES.PAID]: "Pago",
    [PAYMENT_STATUSES.FAILED]: "Recusado",
    [PAYMENT_STATUSES.CANCELLED]: "Cancelado",
    [PAYMENT_STATUSES.REFUNDED]: "Reembolsado",
    [PAYMENT_STATUSES.PARTIALLY_REFUNDED]: "Reembolsado em parte",
});

const PAYMENT_STATUS_TONES = Object.freeze({
    [PAYMENT_STATUSES.PENDING]: "warning",
    [PAYMENT_STATUSES.PROCESSING]: "info",
    [PAYMENT_STATUSES.PAID]: "success",
    [PAYMENT_STATUSES.FAILED]: "danger",
    [PAYMENT_STATUSES.CANCELLED]: "neutral",
    [PAYMENT_STATUSES.REFUNDED]: "neutral",
    [PAYMENT_STATUSES.PARTIALLY_REFUNDED]: "info",
});

const REFUND_STATUS_LABELS = Object.freeze({
    [REFUND_STATUSES.REQUESTED]: "Solicitado",
    [REFUND_STATUSES.PROCESSING]: "Em processamento",
    [REFUND_STATUSES.COMPLETED]: "Concluído",
    [REFUND_STATUSES.FAILED]: "Falhou",
});

const REFUND_STATUS_TONES = Object.freeze({
    [REFUND_STATUSES.REQUESTED]: "warning",
    [REFUND_STATUSES.PROCESSING]: "info",
    [REFUND_STATUSES.COMPLETED]: "success",
    [REFUND_STATUSES.FAILED]: "danger",
});

const PAYMENT_METHOD_LABELS = Object.freeze({
    [PAYMENT_METHODS.CREDIT_CARD]: "Cartão de crédito",
    [PAYMENT_METHODS.DEBIT_CARD]: "Cartão de débito",
    [PAYMENT_METHODS.PIX]: "PIX",
});

function toOptions(labels) {
    return Object.freeze(
        Object.entries(labels).map(([value, label]) =>
            Object.freeze({ value, label }),
        ),
    );
}

export const PAYMENT_STATUS_OPTIONS = toOptions(PAYMENT_STATUS_LABELS);

export const REFUND_STATUS_OPTIONS = toOptions(REFUND_STATUS_LABELS);

export function getPaymentStatusLabel(status) {
    return PAYMENT_STATUS_LABELS[status] ?? status;
}

export function getPaymentStatusTone(status) {
    return PAYMENT_STATUS_TONES[status] ?? "neutral";
}

export function getRefundStatusLabel(status) {
    return REFUND_STATUS_LABELS[status] ?? status;
}

export function getRefundStatusTone(status) {
    return REFUND_STATUS_TONES[status] ?? "neutral";
}

export function getPaymentMethodLabel(method) {
    return PAYMENT_METHOD_LABELS[method] ?? method;
}

export function formatInstallments(installments) {
    return installments === 1 ? "à vista" : `${installments}x`;
}

function readStatus(value, labels) {
    if (typeof value !== "string") {
        return undefined;
    }
    const status = value.trim();
    return labels[status] ? status : undefined;
}

function readPage(page) {
    const result = paginationQuerySchema.safeParse({ page });
    return result.success ? result.data : paginationQuerySchema.parse({});
}

export function readAdminPaymentQuery(searchParams = {}) {
    return {
        status: readStatus(searchParams.status, PAYMENT_STATUS_LABELS),
        ...readPage(searchParams.page),
    };
}

export function readAdminRefundQuery(searchParams = {}) {
    return {
        status: readStatus(searchParams.status, REFUND_STATUS_LABELS),
        ...readPage(searchParams.page),
    };
}

function buildListHref(path, status, page) {
    const params = new URLSearchParams();
    if (status) {
        params.set("status", status);
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query ? `${path}?${query}` : path;
}

export function buildAdminPaymentsHref(status, page = 1) {
    return buildListHref(ADMIN_PAYMENTS_PATH, status, page);
}

export function buildAdminRefundsHref(status, page = 1) {
    return buildListHref(ADMIN_REFUNDS_PATH, status, page);
}
