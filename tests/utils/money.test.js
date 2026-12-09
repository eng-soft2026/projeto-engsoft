import { describe, expect, it } from "vitest";
import {
    compareAmounts,
    createDecimalPattern,
    floorToCents,
    formatDecimal,
    toCents,
    toDecimalString,
} from "../../src/utils/money.js";

describe("toDecimalString", () => {
    it("pads to 2 places without going through float arithmetic", () => {
        expect(toDecimalString("350")).toBe("350.00");
        expect(toDecimalString("0.1")).toBe("0.10");
        expect(toDecimalString("99999999.99")).toBe("99999999.99");
    });
});

describe("toCents", () => {
    it.each([
        ["1100.00", 110000],
        ["0.29", 29],
        ["1.15", 115],
        ["12.349", 1234],
    ])("converts %s to %i integer cents", (value, cents) => {
        expect(toCents(value)).toBe(cents);
    });
});

describe("formatDecimal", () => {
    it("returns null for a missing value", () => {
        expect(formatDecimal(null)).toBeNull();
        expect(formatDecimal(undefined)).toBeNull();
    });

    it("formats a stored value with 2 places", () => {
        expect(formatDecimal("12.5")).toBe("12.50");
    });
});

describe("createDecimalPattern", () => {
    it("limits the integer digits and allows at most 2 decimal places", () => {
        const pattern = createDecimalPattern(3);

        expect(pattern.test("999")).toBe(true);
        expect(pattern.test("999.99")).toBe(true);
        expect(pattern.test("1000")).toBe(false);
        expect(pattern.test("9.999")).toBe(false);
        expect(pattern.test("-1")).toBe(false);
    });
});

describe("floorToCents", () => {
    it("always rounds down to 2 places", () => {
        expect(floorToCents("12.349").toString()).toBe("12.34");
        expect(floorToCents("12.341").toString()).toBe("12.34");
        expect(floorToCents("0.009").toString()).toBe("0");
        expect(floorToCents("10").toString()).toBe("10");
    });
});

describe("compareAmounts", () => {
    it.each([
        ["100.00", "99.99", 1],
        ["100", "100.00", 0],
        ["0.1", "0.2", -1],
    ])("compares %s with %s", (first, second, expected) => {
        expect(compareAmounts(first, second)).toBe(expected);
    });
});
