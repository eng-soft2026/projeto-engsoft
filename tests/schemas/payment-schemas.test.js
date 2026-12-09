import { describe, expect, it } from "vitest";
import { createPaymentIntentSchema } from "../../src/schemas/payment-schemas.js";
import { buildPaymentIntentInput } from "../helpers/factories/index.js";

describe("createPaymentIntentSchema", () => {
    it.each(["CREDIT_CARD", "DEBIT_CARD", "PIX"])("accepts %s", (method) => {
        const input = buildPaymentIntentInput({ method });

        expect(createPaymentIntentSchema.parse(input)).toEqual(input);
    });

    it("defaults to a single installment", () => {
        const input = buildPaymentIntentInput({ installments: undefined });

        expect(createPaymentIntentSchema.parse(input).installments).toBe(1);
    });

    it("drops an amount sent by the client", () => {
        const input = buildPaymentIntentInput({ amount: "0.01" });

        expect(createPaymentIntentSchema.parse(input)).not.toHaveProperty(
            "amount",
        );
    });

    it.each([
        ["reservationId", "abc", "Identificador de reserva inválido."],
        ["method", "BOLETO", "Forma de pagamento inválida."],
        ["installments", 0, "O número de parcelas"],
        ["installments", 13, "O número de parcelas"],
        ["installments", 1.5, "O número de parcelas"],
        ["installments", "2", "O número de parcelas"],
    ])("refuses %s = %s", (field, value, message) => {
        const result = createPaymentIntentSchema.safeParse(
            buildPaymentIntentInput({ [field]: value }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].message).toContain(message);
    });
});
