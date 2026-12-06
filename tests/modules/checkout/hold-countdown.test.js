import { describe, expect, it } from "vitest";
import {
    formatRemaining,
    getRemainingMs,
    HOLD_PHASES,
    HOLD_WARNING_MS,
    resolveHoldPhase,
} from "../../../src/modules/checkout/hold-countdown.js";

const EXPIRES_AT = "2027-03-10T15:15:00.000Z";
const EXPIRES_AT_MS = Date.parse(EXPIRES_AT);

describe("getRemainingMs", () => {
    it("returns the time left until the server deadline", () => {
        expect(getRemainingMs(EXPIRES_AT, EXPIRES_AT_MS - 90_000)).toBe(90_000);
    });

    it("never goes below zero after the deadline", () => {
        expect(getRemainingMs(EXPIRES_AT, EXPIRES_AT_MS + 5_000)).toBe(0);
    });

    it("treats an invalid deadline as expired", () => {
        expect(getRemainingMs("not-a-date", EXPIRES_AT_MS)).toBe(0);
        expect(getRemainingMs(null, EXPIRES_AT_MS)).toBe(0);
    });
});

describe("resolveHoldPhase", () => {
    it("is active above the warning threshold", () => {
        expect(resolveHoldPhase(HOLD_WARNING_MS + 1)).toBe(HOLD_PHASES.ACTIVE);
    });

    it("warns from two minutes left", () => {
        expect(resolveHoldPhase(HOLD_WARNING_MS)).toBe(HOLD_PHASES.WARNING);
        expect(resolveHoldPhase(1)).toBe(HOLD_PHASES.WARNING);
    });

    it("expires at zero", () => {
        expect(resolveHoldPhase(0)).toBe(HOLD_PHASES.EXPIRED);
    });
});

describe("formatRemaining", () => {
    it("formats minutes and seconds with two digits", () => {
        expect(formatRemaining(15 * 60_000)).toBe("15:00");
        expect(formatRemaining(65_000)).toBe("01:05");
        expect(formatRemaining(0)).toBe("00:00");
    });

    it("rounds partial seconds up so zero only shows when expired", () => {
        expect(formatRemaining(1)).toBe("00:01");
        expect(formatRemaining(59_001)).toBe("01:00");
    });

    it("clamps negative values", () => {
        expect(formatRemaining(-1_000)).toBe("00:00");
    });
});
