import { randomUUID } from "node:crypto";

export function buildPromotionInput(overrides = {}) {
    return {
        name: "Semana do mar",
        discountType: "PERCENTAGE",
        discountValue: "10.00",
        validFrom: "2026-12-10",
        validUntil: "2026-12-31",
        stayFrom: "2027-01-05",
        stayUntil: "2027-02-28",
        targets: [{ type: "HOTEL", id: randomUUID() }],
        ...overrides,
    };
}
