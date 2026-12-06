import { describe, expect, it } from "vitest";
import {
    availabilityBlockParamsSchema,
    createAvailabilityBlockSchema,
} from "../../src/schemas/availability-block-schemas.js";

function buildInput(overrides = {}) {
    return {
        startDate: "2026-12-20",
        endDate: "2026-12-21",
        reason: "  Manutenção  ",
        ...overrides,
    };
}

describe("createAvailabilityBlockSchema", () => {
    it("accepts a one-night block and trims the reason", () => {
        expect(createAvailabilityBlockSchema.parse(buildInput())).toEqual({
            startDate: "2026-12-20",
            endDate: "2026-12-21",
            reason: "Manutenção",
        });
    });

    it.each([
        ["an end equal to the start", { endDate: "2026-12-20" }],
        ["an end before the start", { endDate: "2026-12-19" }],
        ["an invalid date", { startDate: "2026-02-30" }],
        ["a date in another format", { endDate: "21/12/2026" }],
        ["a blank reason", { reason: "   " }],
        ["a reason over 500 characters", { reason: "a".repeat(501) }],
        ["no reason", { reason: undefined }],
    ])("refuses %s", (name, overrides) => {
        expect(
            createAvailabilityBlockSchema.safeParse(buildInput(overrides))
                .success,
        ).toBe(false);
    });
});

describe("availabilityBlockParamsSchema", () => {
    it("requires a UUID", () => {
        expect(
            availabilityBlockParamsSchema.safeParse({ id: "block-1" }).success,
        ).toBe(false);
        expect(
            availabilityBlockParamsSchema.safeParse({
                id: "d1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0005",
            }).success,
        ).toBe(true);
    });
});
