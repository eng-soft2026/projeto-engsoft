import { describe, expect, it } from "vitest";
import {
    assertValidPromotionTerms,
    resolvePromotionStatus,
} from "../../../src/modules/promotions/promotion-rules.js";
import { buildPromotionInput } from "../../helpers/factories/index.js";

const TODAY = "2026-12-15";

describe("assertValidPromotionTerms", () => {
    it.each([
        ["PERCENTAGE", "1.00"],
        ["PERCENTAGE", "70.00"],
        ["FIXED_AMOUNT", "1.00"],
        ["FIXED_AMOUNT", "500.00"],
    ])("accepts %s of %s (RN093)", (discountType, discountValue) => {
        expect(() =>
            assertValidPromotionTerms(
                buildPromotionInput({ discountType, discountValue }),
            ),
        ).not.toThrow();
    });

    it.each([
        ["PERCENTAGE", "0.99", "entre 1% e 70%"],
        ["PERCENTAGE", "70.01", "entre 1% e 70%"],
        ["FIXED_AMOUNT", "0.99", "pelo menos R$ 1,00"],
    ])("refuses %s of %s", (discountType, discountValue, message) => {
        expect(() =>
            assertValidPromotionTerms(
                buildPromotionInput({ discountType, discountValue }),
            ),
        ).toThrow(message);
    });

    it("accepts periods of a single day", () => {
        expect(() =>
            assertValidPromotionTerms(
                buildPromotionInput({
                    validFrom: TODAY,
                    validUntil: TODAY,
                    stayFrom: TODAY,
                    stayUntil: TODAY,
                }),
            ),
        ).not.toThrow();
    });

    it.each([
        [{ validFrom: "2027-01-01" }, "fim da validade"],
        [{ stayFrom: "2027-03-01" }, "fim do período de hospedagem"],
    ])("refuses the inverted period %j", (overrides, message) => {
        expect(() =>
            assertValidPromotionTerms(buildPromotionInput(overrides)),
        ).toThrow(message);
    });
});

describe("resolvePromotionStatus", () => {
    it.each([
        ["SCHEDULED", "2026-12-16", "2026-12-20", true],
        ["ACTIVE", "2026-12-15", "2026-12-15", true],
        ["INACTIVE", "2026-12-16", "2026-12-20", false],
        ["EXPIRED", "2026-12-01", "2026-12-14", true],
        ["EXPIRED", "2026-12-01", "2026-12-14", false],
    ])("is %s from %s to %s", (status, validFrom, validUntil, isActive) => {
        expect(
            resolvePromotionStatus({ validFrom, validUntil, isActive }, TODAY),
        ).toBe(status);
    });
});
