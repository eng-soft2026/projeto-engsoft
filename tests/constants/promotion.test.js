import { describe, expect, it } from "vitest";
import {
    DISCOUNT_TYPES,
    MAX_PERCENTAGE_DISCOUNT,
    MIN_FIXED_DISCOUNT,
    MIN_NIGHTLY_PRICE_AFTER_DISCOUNT,
    MIN_PERCENTAGE_DISCOUNT,
} from "../../src/constants/promotion.js";
import { readPrismaEnumValues } from "../helpers/prisma-schema.js";

describe("promotion constants", () => {
    it("lists the discount types of doc 25 §20", () => {
        expect(Object.values(DISCOUNT_TYPES).sort()).toEqual([
            "FIXED_AMOUNT",
            "PERCENTAGE",
        ]);
    });

    it("matches the DiscountType enum in the Prisma schema", () => {
        expect(Object.values(DISCOUNT_TYPES).sort()).toEqual(
            readPrismaEnumValues("DiscountType").sort(),
        );
        expect(Object.isFrozen(DISCOUNT_TYPES)).toBe(true);
    });

    it("keeps the discount limits of RN093 and RN094", () => {
        expect(MIN_PERCENTAGE_DISCOUNT).toBe(1);
        expect(MAX_PERCENTAGE_DISCOUNT).toBe(70);
        expect(MIN_FIXED_DISCOUNT).toBe("1.00");
        expect(MIN_NIGHTLY_PRICE_AFTER_DISCOUNT).toBe("1.00");
    });
});
