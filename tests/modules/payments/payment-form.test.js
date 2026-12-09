import { describe, expect, it } from "vitest";
import {
    buildPaymentReturnUrl,
    canChooseInstallments,
    isPaymentPending,
    isPaymentSettled,
    listInstallmentOptions,
    resolveInstallments,
} from "../../../src/modules/payments/payment-form.js";

describe("payment form", () => {
    it.each([
        ["CREDIT_CARD", 12, true],
        ["CREDIT_CARD", 1, false],
        ["DEBIT_CARD", 12, false],
        ["PIX", 12, false],
    ])("lets %s choose installments up to %i: %s", (method, max, expected) => {
        expect(canChooseInstallments(method, max)).toBe(expected);
    });

    it("lists the installment options informed by the API", () => {
        const options = listInstallmentOptions(12);

        expect(options).toHaveLength(12);
        expect(options[0]).toEqual({ value: "1", label: "À vista" });
        expect(options[11]).toEqual({ value: "12", label: "12x sem juros" });
        expect(listInstallmentOptions(undefined)).toEqual([
            { value: "1", label: "À vista" },
        ]);
    });

    it("sends one installment unless the credit card can split", () => {
        expect(resolveInstallments("CREDIT_CARD", 6, 12)).toBe(6);
        expect(resolveInstallments("CREDIT_CARD", 20, 12)).toBe(12);
        expect(resolveInstallments("CREDIT_CARD", 6, 1)).toBe(1);
        expect(resolveInstallments("PIX", 6, 12)).toBe(1);
    });

    it("reads the server state of the reservation", () => {
        expect(isPaymentSettled({ status: "CONFIRMED" })).toBe(true);
        expect(isPaymentSettled({ status: "PENDING_PAYMENT" })).toBe(false);
        expect(isPaymentPending({ status: "PENDING_PAYMENT" })).toBe(true);
        expect(isPaymentPending({ status: "CANCELLED" })).toBe(false);
    });

    it("returns to the confirmation screen after an external confirmation", () => {
        expect(
            buildPaymentReturnUrl("reservation-1", "http://localhost:3000"),
        ).toBe("http://localhost:3000/reservations/reservation-1/confirmation");
    });
});
