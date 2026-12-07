import { describe, expect, it } from "vitest";
import {
    EMPTY_RATING,
    presentAggregateRating,
    presentRatingSummary,
    roundRatingAverage,
    summarizeRatingsByKey,
} from "../../../src/modules/reviews/review-rating.js";

describe("roundRatingAverage", () => {
    it.each([
        [4, 4],
        [4.25, 4.3],
        [4.24, 4.2],
        [3.3333, 3.3],
    ])("rounds %s to %s", (value, expected) => {
        expect(roundRatingAverage(value)).toBe(expected);
    });
});

describe("presentRatingSummary", () => {
    it("returns the empty rating without reviews", () => {
        expect(presentRatingSummary({ total: 0, count: 0 })).toEqual(
            EMPTY_RATING,
        );
    });

    it("returns the rounded average and the count", () => {
        expect(presentRatingSummary({ total: 13, count: 3 })).toEqual({
            average: 4.3,
            count: 3,
        });
    });
});

describe("presentAggregateRating", () => {
    it("returns the empty rating when nothing was aggregated", () => {
        expect(
            presentAggregateRating({
                _avg: { overallScore: null },
                _count: { _all: 0 },
            }),
        ).toEqual(EMPTY_RATING);
    });

    it("reads the Prisma aggregate", () => {
        expect(
            presentAggregateRating({
                _avg: { overallScore: 4.5 },
                _count: { _all: 2 },
            }),
        ).toEqual({ average: 4.5, count: 2 });
    });
});

describe("summarizeRatingsByKey", () => {
    it("averages the scores per key", () => {
        const ratings = summarizeRatingsByKey([
            { key: "unit-a", score: 5 },
            { key: "unit-b", score: 2 },
            { key: "unit-a", score: 4 },
        ]);

        expect(ratings.get("unit-a")).toEqual({ average: 4.5, count: 2 });
        expect(ratings.get("unit-b")).toEqual({ average: 2, count: 1 });
        expect(ratings.has("unit-c")).toBe(false);
    });
});
