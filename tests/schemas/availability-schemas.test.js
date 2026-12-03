import { describe, expect, it } from "vitest";
import { availabilityQuerySchema } from "../../src/schemas/availability-schemas.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function buildQuery(overrides = {}) {
    return {
        unitId: UNIT_ID,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        guests: "2",
        ...overrides,
    };
}

describe("availabilityQuerySchema", () => {
    it("accepts a valid query and coerces guests", () => {
        const result = availabilityQuerySchema.parse(buildQuery());

        expect(result).toEqual({
            unitId: UNIT_ID,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            guests: 2,
        });
    });

    it("defaults guests to one", () => {
        const result = availabilityQuerySchema.parse(
            buildQuery({ guests: undefined }),
        );

        expect(result.guests).toBe(1);
    });

    it.each([
        ["an invalid unit id", { unitId: "unit-1" }],
        ["a malformed check-in", { checkIn: "10/12/2026" }],
        ["an impossible check-out", { checkOut: "2026-02-30" }],
        ["a missing check-in", { checkIn: undefined }],
        ["check-out equal to check-in", { checkOut: "2026-12-10" }],
        ["check-out before check-in", { checkOut: "2026-12-09" }],
        ["zero guests", { guests: "0" }],
        ["fractional guests", { guests: "1.5" }],
        ["too many guests", { guests: "51" }],
        ["non-numeric guests", { guests: "two" }],
    ])("rejects %s", (_, overrides) => {
        const result = availabilityQuerySchema.safeParse(buildQuery(overrides));

        expect(result.success).toBe(false);
    });
});
