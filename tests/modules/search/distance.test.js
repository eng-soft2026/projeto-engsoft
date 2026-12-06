import { describe, expect, it } from "vitest";
import {
    buildBoundingBox,
    calculateDistanceKm,
    calculateDistanceToKm,
    isWithinRadius,
} from "../../../src/modules/search/distance.js";

const SAO_PAULO = Object.freeze({ latitude: -23.5505, longitude: -46.6333 });
const RIO_DE_JANEIRO = Object.freeze({
    latitude: -22.9068,
    longitude: -43.1729,
});

describe("calculateDistanceKm", () => {
    it("is zero for the same point", () => {
        expect(calculateDistanceKm(SAO_PAULO, SAO_PAULO)).toBe(0);
    });

    it("measures the great-circle distance between two cities", () => {
        expect(calculateDistanceKm(SAO_PAULO, RIO_DE_JANEIRO)).toBeCloseTo(
            361,
            0,
        );
    });

    it("is symmetric", () => {
        expect(calculateDistanceKm(RIO_DE_JANEIRO, SAO_PAULO)).toBeCloseTo(
            calculateDistanceKm(SAO_PAULO, RIO_DE_JANEIRO),
            9,
        );
    });
});

describe("buildBoundingBox", () => {
    it("contains every point of the circle", () => {
        const radiusKm = 50;
        const box = buildBoundingBox(SAO_PAULO, radiusKm);
        const northDegrees = radiusKm / 111.2;

        expect(box.maxLatitude).toBeGreaterThanOrEqual(
            SAO_PAULO.latitude + northDegrees - 0.001,
        );
        expect(box.minLatitude).toBeLessThanOrEqual(
            SAO_PAULO.latitude - northDegrees + 0.001,
        );
        const east = {
            latitude: SAO_PAULO.latitude,
            longitude: box.maxLongitude,
        };
        expect(calculateDistanceKm(SAO_PAULO, east)).toBeGreaterThanOrEqual(
            radiusKm,
        );
    });
});

describe("isWithinRadius", () => {
    it("accepts a point inside the radius given as decimal strings", () => {
        expect(
            isWithinRadius(
                SAO_PAULO,
                { latitude: "-23.5600", longitude: "-46.6400" },
                5,
            ),
        ).toBe(true);
    });

    it("refuses a point outside the radius", () => {
        expect(isWithinRadius(SAO_PAULO, RIO_DE_JANEIRO, 300)).toBe(false);
    });

    it.each([
        ["no address", null],
        ["no latitude", { latitude: null, longitude: "-46.6" }],
        ["no longitude", { latitude: "-23.5", longitude: null }],
    ])("refuses a unit with %s", (name, coordinates) => {
        expect(isWithinRadius(SAO_PAULO, coordinates, 500)).toBe(false);
    });
});

describe("calculateDistanceToKm", () => {
    it("measures the distance to coordinates given as decimal strings", () => {
        expect(
            calculateDistanceToKm(SAO_PAULO, {
                latitude: String(RIO_DE_JANEIRO.latitude),
                longitude: String(RIO_DE_JANEIRO.longitude),
            }),
        ).toBeCloseTo(calculateDistanceKm(SAO_PAULO, RIO_DE_JANEIRO), 6);
    });

    it.each([
        ["no address", null],
        ["no latitude", { latitude: null, longitude: "-46.6" }],
        ["no longitude", { latitude: "-23.5", longitude: undefined }],
    ])("is null for a unit with %s", (name, coordinates) => {
        expect(calculateDistanceToKm(SAO_PAULO, coordinates)).toBeNull();
    });
});
