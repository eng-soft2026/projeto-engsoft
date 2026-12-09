import {
    PaymentMethod,
    PaymentStatus,
    RefundStatus,
    StripeWebhookEventStatus,
} from "../generated/prisma/enums.ts";

export const PAYMENT_METHODS = Object.freeze({ ...PaymentMethod });

export const PAYMENT_STATUSES = Object.freeze({ ...PaymentStatus });

export const STRIPE_WEBHOOK_EVENT_STATUSES = Object.freeze({
    ...StripeWebhookEventStatus,
});

export const REFUND_STATUSES = Object.freeze({ ...RefundStatus });

export const MIN_INSTALLMENTS = 1;

export const MAX_INSTALLMENTS = 12;

export const INSTALLMENTS_MIN_GROSS_AMOUNT = "1500.00";

export const MIN_PIX_EXPIRATION_MS = 60 * 1000;
