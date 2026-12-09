import { randomUUID } from "node:crypto";

export function buildPaymentIntentInput(overrides = {}) {
    return {
        reservationId: randomUUID(),
        method: "CREDIT_CARD",
        installments: 1,
        ...overrides,
    };
}
