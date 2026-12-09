import { describe, expect, it } from "vitest";
import {
    assertInstallmentsAllowed,
    assertReservationPayable,
    isSamePaymentRequest,
} from "../../../src/modules/payments/payment-rules.js";

const NOW = new Date("2026-12-09T12:00:00.000Z");

describe("assertInstallmentsAllowed (RN062)", () => {
    it.each([
        ["CREDIT_CARD", 1, "100.00"],
        ["DEBIT_CARD", 1, "2000.00"],
        ["PIX", 1, "2000.00"],
        ["CREDIT_CARD", 2, "1500.01"],
        ["CREDIT_CARD", 12, "1500.01"],
    ])("accepts %s in %i over %s", (method, installments, grossAmount) => {
        expect(() =>
            assertInstallmentsAllowed({ method, installments, grossAmount }),
        ).not.toThrow();
    });

    it.each([
        ["CREDIT_CARD", 2, "1500.00"],
        ["CREDIT_CARD", 12, "1499.99"],
        ["DEBIT_CARD", 2, "2000.00"],
        ["PIX", 2, "2000.00"],
    ])("refuses %s in %i over %s", (method, installments, grossAmount) => {
        expect(() =>
            assertInstallmentsAllowed({ method, installments, grossAmount }),
        ).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
    });
});

describe("assertReservationPayable", () => {
    it("accepts a pending reservation inside the hold", () => {
        expect(() =>
            assertReservationPayable(
                {
                    status: "PENDING_PAYMENT",
                    holdExpiresAt: new Date(NOW.getTime() + 1),
                },
                NOW,
            ),
        ).not.toThrow();
    });

    it.each([
        ["CONFIRMED", NOW, "INVALID_RESERVATION_STATUS"],
        ["CANCELLED", NOW, "INVALID_RESERVATION_STATUS"],
        ["PENDING_PAYMENT", NOW, "HOLD_EXPIRED"],
        ["PENDING_PAYMENT", null, "HOLD_EXPIRED"],
    ])("refuses %s with the hold at %s", (status, holdExpiresAt, code) => {
        expect(() =>
            assertReservationPayable({ status, holdExpiresAt }, NOW),
        ).toThrow(expect.objectContaining({ code }));
    });
});

describe("isSamePaymentRequest", () => {
    const payment = {
        method: "CREDIT_CARD",
        installments: 2,
        amount: "2200.00",
    };

    it("compares method, installments and amount", () => {
        expect(
            isSamePaymentRequest(payment, { ...payment, amount: "2200" }),
        ).toBe(true);
        expect(
            isSamePaymentRequest(payment, { ...payment, method: "PIX" }),
        ).toBe(false);
        expect(
            isSamePaymentRequest(payment, { ...payment, installments: 3 }),
        ).toBe(false);
        expect(
            isSamePaymentRequest(payment, { ...payment, amount: "2200.01" }),
        ).toBe(false);
    });
});
