import { describe, expect, it } from "vitest";
import {
    RELEVANCE_WEIGHTS,
    calculateRateScore,
    calculateRatingScore,
    calculateRelevance,
    calculateStayScore,
} from "../../../src/modules/search/relevance-calculator.js";

describe("RELEVANCE_WEIGHTS", () => {
    it("uses the doc 23 weights, which sum to one", () => {
        expect(RELEVANCE_WEIGHTS).toEqual({
            rating: 0.35,
            stays: 0.3,
            ctr: 0.2,
            favorites: 0.15,
        });
        const total = Object.values(RELEVANCE_WEIGHTS).reduce(
            (sum, weight) => sum + weight,
            0,
        );
        expect(total).toBeCloseTo(1, 10);
    });
});

describe("calculateRatingScore", () => {
    it.each([
        ["no rating", null, 0],
        ["undefined rating", undefined, 0],
        ["zero", 0, 0],
        ["half", 2.5, 0.5],
        ["top rating", 5, 1],
        ["a decimal string", "4.00", 0.8],
        ["above the scale", 6, 1],
        ["negative", -1, 0],
    ])("%s", (name, rating, expected) => {
        expect(calculateRatingScore(rating)).toBeCloseTo(expected, 10);
    });
});

describe("calculateRateScore", () => {
    it.each([
        ["no impressions and no events", 0, 0, 0],
        ["events without impressions divide by one", 1, 0, 1],
        ["a quarter of the impressions", 5, 20, 0.25],
        ["more events than impressions", 30, 20, 1],
        ["negative counts", -3, 10, 0],
    ])("%s", (name, count, impressions, expected) => {
        expect(calculateRateScore(count, impressions)).toBeCloseTo(
            expected,
            10,
        );
    });
});

describe("calculateStayScore", () => {
    it.each([
        ["no stays anywhere", 0, 0, 0],
        ["no stays in this unit", 0, 10, 0],
        ["the busiest unit", 10, 10, 1],
        ["logarithmic between", 3, 15, Math.log(4) / Math.log(16)],
        ["above the max", 20, 10, 1],
    ])("%s", (name, stays, max, expected) => {
        expect(calculateStayScore(stays, max)).toBeCloseTo(expected, 10);
    });
});

describe("calculateRelevance", () => {
    it("is zero without any metric", () => {
        expect(calculateRelevance()).toBe(0);
        expect(calculateRelevance({}, { maxCompletedStays: 5 })).toBe(0);
    });

    it("is one when every component is at its maximum", () => {
        const score = calculateRelevance(
            {
                averageRating: 5,
                completedStays: 8,
                impressions: 10,
                clicks: 10,
                favorites: 10,
            },
            { maxCompletedStays: 8 },
        );

        expect(score).toBeCloseTo(1, 10);
    });

    it("applies the doc 23 formula exactly", () => {
        const metrics = {
            averageRating: 4,
            completedStays: 3,
            impressions: 40,
            clicks: 10,
            favorites: 4,
        };
        const expected =
            (4 / 5) * 0.35 +
            (Math.log(1 + 3) / Math.log(1 + 15)) * 0.3 +
            (10 / 40) * 0.2 +
            (4 / 40) * 0.15;

        expect(
            calculateRelevance(metrics, { maxCompletedStays: 15 }),
        ).toBeCloseTo(expected, 12);
    });

    it.each([
        ["rating", { averageRating: 5 }, 0.35],
        ["stays", { completedStays: 2 }, 0.3],
        ["ctr", { impressions: 1, clicks: 1 }, 0.2],
        ["favorites", { impressions: 1, favorites: 1 }, 0.15],
    ])("weights the %s component alone", (name, metrics, expected) => {
        expect(
            calculateRelevance(metrics, { maxCompletedStays: 2 }),
        ).toBeCloseTo(expected, 12);
    });
});
