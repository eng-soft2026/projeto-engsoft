import { describe, expect, it } from "vitest";
import {
    INSTALLMENTS_MIN_GROSS_AMOUNT,
    MAX_INSTALLMENTS,
    MIN_INSTALLMENTS,
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    REFUND_STATUSES,
    STRIPE_WEBHOOK_EVENT_STATUSES,
} from "../../src/constants/payment.js";
import { readPrismaEnumValues } from "../helpers/prisma-schema.js";

describe("payment constants", () => {
    it("lists the payment methods of doc 25 §16", () => {
        expect(Object.values(PAYMENT_METHODS).sort()).toEqual([
            "CREDIT_CARD",
            "DEBIT_CARD",
            "PIX",
        ]);
    });

    it("lists the payment states of doc 12", () => {
        expect(Object.values(PAYMENT_STATUSES).sort()).toEqual([
            "CANCELLED",
            "FAILED",
            "PAID",
            "PARTIALLY_REFUNDED",
            "PENDING",
            "PROCESSING",
            "REFUNDED",
        ]);
    });

    it("lists the webhook event states of doc 25 §16", () => {
        expect(Object.values(STRIPE_WEBHOOK_EVENT_STATUSES).sort()).toEqual([
            "FAILED",
            "PROCESSED",
            "RECEIVED",
        ]);
    });

    it("lists the refund states of doc 25 §17", () => {
        expect(Object.values(REFUND_STATUSES).sort()).toEqual([
            "COMPLETED",
            "FAILED",
            "PROCESSING",
            "REQUESTED",
        ]);
    });

    it.each([
        ["PaymentMethod", PAYMENT_METHODS],
        ["PaymentStatus", PAYMENT_STATUSES],
        ["StripeWebhookEventStatus", STRIPE_WEBHOOK_EVENT_STATUSES],
        ["RefundStatus", REFUND_STATUSES],
    ])("matches the %s enum in the Prisma schema", (enumName, values) => {
        expect(Object.values(values).sort()).toEqual(
            readPrismaEnumValues(enumName).sort(),
        );
        expect(Object.isFrozen(values)).toBe(true);
    });

    it("allows up to 12 installments above R$ 1.500,00 gross (doc 12)", () => {
        expect(MIN_INSTALLMENTS).toBe(1);
        expect(MAX_INSTALLMENTS).toBe(12);
        expect(INSTALLMENTS_MIN_GROSS_AMOUNT).toBe("1500.00");
    });
});
