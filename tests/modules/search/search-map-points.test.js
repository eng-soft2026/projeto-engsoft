import { describe, expect, it } from "vitest";
import {
    buildMapBounds,
    buildMapPoints,
    formatMissingLocationCount,
} from "../../../src/modules/search/search-map-points.js";

function buildResult(unitId, latitude, longitude) {
    return { unitId, location: { latitude, longitude } };
}

describe("buildMapPoints", () => {
    it("keeps only results with both coordinates, converted to numbers", () => {
        const located = buildResult("a", "-23.550520", "-46.633308");
        const points = buildMapPoints([
            located,
            buildResult("b", null, null),
            buildResult("c", "-23.5", null),
            buildResult("d", "", "-46.6"),
            buildResult("e", "abc", "-46.6"),
        ]);

        expect(points).toEqual([
            { result: located, position: [-23.55052, -46.633308] },
        ]);
    });

    it("accepts a result without location", () => {
        expect(buildMapPoints([{ unitId: "a" }])).toEqual([]);
    });
});

describe("buildMapBounds", () => {
    it("returns null without points", () => {
        expect(buildMapBounds([])).toBeNull();
    });

    it("returns the south-west and north-east corners", () => {
        const points = [
            { position: [-23.5, -46.6] },
            { position: [-22.9, -43.2] },
            { position: [-25.4, -49.3] },
        ];

        expect(buildMapBounds(points)).toEqual([
            [-25.4, -49.3],
            [-22.9, -43.2],
        ]);
    });
});

describe("formatMissingLocationCount", () => {
    it("uses singular and plural", () => {
        expect(formatMissingLocationCount(1)).toBe(
            "1 hospedagem desta página não tem localização e aparece só na lista.",
        );
        expect(formatMissingLocationCount(3)).toBe(
            "3 hospedagens desta página não têm localização e aparecem só na lista.",
        );
    });
});
