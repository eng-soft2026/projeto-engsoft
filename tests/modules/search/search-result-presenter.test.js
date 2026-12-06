import { describe, expect, it } from "vitest";
import {
    buildUnitResultHref,
    countNights,
    presentSearchResult,
} from "../../../src/modules/search/search-result-presenter.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function buildCard(overrides = {}) {
    return {
        unitId: UNIT_ID,
        unitName: "Unidade Centro",
        price: null,
        ...overrides,
    };
}

describe("countNights", () => {
    it("counts the nights between the dates", () => {
        expect(
            countNights({ checkIn: "2027-02-27", checkOut: "2027-03-02" }),
        ).toBe(3);
    });

    it("returns null without dates", () => {
        expect(countNights({})).toBeNull();
    });
});

describe("presentSearchResult", () => {
    it("rounds the price per night down to the cent", () => {
        const result = presentSearchResult(buildCard({ price: "100.00" }), {
            checkIn: "2027-01-05",
            checkOut: "2027-01-08",
        });

        expect(result.price).toEqual({
            total: "100.00",
            perNight: "33.33",
            nights: 3,
        });
    });

    it("keeps no price without dates", () => {
        const result = presentSearchResult(buildCard(), { adults: 1 });

        expect(result.price).toBeNull();
    });

    it("links the unit page with the stay", () => {
        const result = presentSearchResult(buildCard({ price: "300.00" }), {
            q: "Praia",
            checkIn: "2027-01-05",
            checkOut: "2027-01-08",
            adults: 2,
            children: 0,
            rooms: 1,
        });

        expect(result.href).toBe(
            `/units/${UNIT_ID}?checkIn=2027-01-05&checkOut=2027-01-08&adults=2&children=0&rooms=1`,
        );
    });
});

describe("buildUnitResultHref", () => {
    it("returns the bare unit path without stay parameters", () => {
        expect(
            buildUnitResultHref(UNIT_ID, { checkIn: "", checkOut: null }),
        ).toBe(`/units/${UNIT_ID}`);
    });
});
