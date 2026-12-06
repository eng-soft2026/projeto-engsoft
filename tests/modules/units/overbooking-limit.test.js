import { describe, expect, it } from "vitest";
import {
    resolveEffectiveOverbookingPercent,
    resolveMaxOverbookingPercent,
} from "../../../src/modules/units/overbooking-limit.js";

describe("resolveMaxOverbookingPercent", () => {
    it.each([
        [null, 10],
        [{ value: "abc" }, 10],
        [{ value: "5" }, 5],
        [{ value: "25" }, 10],
    ])("reads %j as %i (RN047, RN127)", (setting, expected) => {
        expect(resolveMaxOverbookingPercent(setting)).toBe(expected);
    });
});

describe("resolveEffectiveOverbookingPercent", () => {
    it.each([
        [8, 10, 8],
        [8, 5, 5],
        [0, 10, 0],
    ])("unit %i%% with max %i%% uses %i%%", (unit, max, expected) => {
        expect(resolveEffectiveOverbookingPercent(unit, max)).toBe(expected);
    });
});
