import { describe, expect, it } from "vitest";
import {
    buildManagerPromotionsHref,
    describePromotionTarget,
    formatPromotionDiscount,
    formatPromotionUsage,
    getPromotionStatusBadge,
    readManagerPromotionQuery,
} from "../../../src/modules/promotions/promotion-labels.js";

const HOTEL_ID = "11111111-1111-4111-8111-111111111111";

describe("promotion labels", () => {
    it("formats percentage and fixed discounts per night", () => {
        expect(
            formatPromotionDiscount({
                discountType: "PERCENTAGE",
                discountValue: "15.00",
            }),
        ).toBe("15% por diária");
        expect(
            formatPromotionDiscount({
                discountType: "PERCENTAGE",
                discountValue: "12.50",
            }),
        ).toBe("12,50% por diária");
        expect(
            formatPromotionDiscount({
                discountType: "FIXED_AMOUNT",
                discountValue: "1250.00",
            }),
        ).toBe("R$ 1.250,00 por diária");
    });

    it("labels statuses, targets and usage", () => {
        expect(getPromotionStatusBadge("SCHEDULED")).toEqual({
            label: "Agendada",
            tone: "info",
        });
        expect(getPromotionStatusBadge("EXPIRED").label).toBe("Expirada");
        expect(describePromotionTarget({ type: "ROOM", name: "101" })).toBe(
            "Quarto 101",
        );
        expect(
            describePromotionTarget({ type: "UNIT", name: "Unidade Centro" }),
        ).toBe("Unidade Centro");
        expect(formatPromotionUsage({ usageCount: 3, usageLimit: 10 })).toBe(
            "3 de 10 usos",
        );
        expect(formatPromotionUsage({ usageCount: 0, usageLimit: null })).toBe(
            "0 usos, sem limite",
        );
    });

    it("reads the query and ignores invalid values", () => {
        expect(
            readManagerPromotionQuery({ hotelId: HOTEL_ID, page: "2" }),
        ).toEqual({ hotelId: HOTEL_ID, page: 2, pageSize: 10 });
        expect(
            readManagerPromotionQuery({ hotelId: "x", page: "abc" }),
        ).toEqual({ hotelId: undefined, page: 1, pageSize: 10 });
    });

    it("builds the list href", () => {
        expect(buildManagerPromotionsHref()).toBe("/manager/promotions");
        expect(buildManagerPromotionsHref({ hotelId: HOTEL_ID }, 3)).toBe(
            `/manager/promotions?hotelId=${HOTEL_ID}&page=3`,
        );
    });
});

describe("getPromotionStatusBadge fallback", () => {
    it("shows an unknown status as inactive", () => {
        expect(getPromotionStatusBadge("UNKNOWN")).toEqual({
            label: "Inativa",
            tone: "neutral",
        });
    });
});
