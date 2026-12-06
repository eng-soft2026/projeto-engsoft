import { describe, expect, it } from "vitest";
import { MAX_IMPRESSION_BATCH_SIZE } from "../../src/constants/search-metrics.js";
import {
    recordClickSchema,
    recordImpressionsSchema,
} from "../../src/schemas/search-metrics-schemas.js";

const SEARCH_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function buildUnitIds(count) {
    return Array.from(
        { length: count },
        (_, index) =>
            `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    );
}

describe("recordImpressionsSchema", () => {
    it("accepts a full batch with a search id", () => {
        const unitIds = buildUnitIds(MAX_IMPRESSION_BATCH_SIZE);

        const result = recordImpressionsSchema.parse({
            unitIds,
            searchId: SEARCH_ID,
        });

        expect(result).toEqual({ unitIds, searchId: SEARCH_ID });
    });

    it("strips unknown fields such as a session id", () => {
        const [unitId] = buildUnitIds(1);

        const result = recordImpressionsSchema.parse({
            unitIds: [unitId],
            sessionId: "abc",
        });

        expect(result).toEqual({ unitIds: [unitId] });
    });

    it.each([
        ["a batch above the ceiling", { unitIds: buildUnitIds(101) }],
        ["an empty batch", { unitIds: [] }],
        ["a missing batch", {}],
        ["an invalid unit id", { unitIds: ["unit-1"] }],
        [
            "a repeated unit",
            { unitIds: [...buildUnitIds(1), ...buildUnitIds(1)] },
        ],
        [
            "an invalid search id",
            { unitIds: buildUnitIds(1), searchId: "search-1" },
        ],
    ])("rejects %s", (_, body) => {
        expect(recordImpressionsSchema.safeParse(body).success).toBe(false);
    });
});

describe("recordClickSchema", () => {
    it("accepts a unit with an optional search id", () => {
        const [unitId] = buildUnitIds(1);

        expect(recordClickSchema.parse({ unitId })).toEqual({ unitId });
        expect(
            recordClickSchema.parse({ unitId, searchId: SEARCH_ID }),
        ).toEqual({ unitId, searchId: SEARCH_ID });
    });

    it.each([
        ["a missing unit", {}],
        ["an invalid unit id", { unitId: "unit-1" }],
        ["a list of units", { unitId: buildUnitIds(2) }],
    ])("rejects %s", (_, body) => {
        expect(recordClickSchema.safeParse(body).success).toBe(false);
    });
});
