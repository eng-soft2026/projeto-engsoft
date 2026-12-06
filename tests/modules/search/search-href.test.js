import { describe, expect, it } from "vitest";
import { SEARCH_FILTER_KEYS } from "../../../src/constants/search.js";
import { searchQuerySchema } from "../../../src/schemas/search-schemas.js";
import {
    buildDestinationHref,
    buildRecentSearchHref,
    buildSearchFormHref,
    buildSearchHref,
} from "../../../src/modules/search/search-href.js";

function readQuery(href) {
    return Object.fromEntries(new URL(href, "http://localhost").searchParams);
}

describe("buildSearchHref", () => {
    it("omits empty values and keeps zero", () => {
        expect(
            buildSearchHref({
                q: "",
                city: null,
                state: undefined,
                amenityIds: [],
                children: 0,
            }),
        ).toBe("/search?children=0");
    });

    it("returns the bare path without parameters", () => {
        expect(buildSearchHref({})).toBe("/search");
    });

    it("joins lists with commas and encodes text", () => {
        expect(
            buildSearchHref({
                q: "São Paulo & região",
                bedTypes: ["DOUBLE", "SINGLE"],
                acceptsPets: true,
            }),
        ).toBe(
            "/search?q=S%C3%A3o+Paulo+%26+regi%C3%A3o&bedTypes=DOUBLE%2CSINGLE&acceptsPets=true",
        );
    });
});

describe("buildSearchFormHref", () => {
    it("serializes the form values with the search API parameter names", () => {
        const href = buildSearchFormHref({
            destination: "Gramado",
            checkIn: "2026-12-12",
            checkOut: "2026-12-15",
            adults: 2,
            children: 1,
            rooms: 1,
        });

        expect(href).toBe(
            "/search?q=Gramado&checkIn=2026-12-12&checkOut=2026-12-15&adults=2&children=1&rooms=1",
        );
        expect(searchQuerySchema.safeParse(readQuery(href)).success).toBe(true);
    });

    it("leaves out the destination and dates when blank", () => {
        expect(
            buildSearchFormHref({
                destination: "",
                checkIn: "",
                checkOut: "",
                adults: 2,
                children: 0,
                rooms: 1,
            }),
        ).toBe("/search?adults=2&children=0&rooms=1");
    });
});

describe("buildSearchFormHref with active filters", () => {
    const form = {
        destination: "Gramado",
        checkIn: "2026-12-12",
        checkOut: "2026-12-15",
        adults: 2,
        children: 0,
        rooms: 1,
    };
    const filters = { minPrice: "200.00", minRating: 4, bedTypes: ["KING"] };

    it("keeps the active filters on a new search", () => {
        expect(buildSearchFormHref(form, filters)).toBe(
            "/search?q=Gramado&checkIn=2026-12-12&checkOut=2026-12-15&adults=2&children=0&rooms=1&minPrice=200.00&minRating=4&bedTypes=KING",
        );
    });

    it("drops the price filter when the dates are removed", () => {
        expect(
            buildSearchFormHref(
                { ...form, checkIn: "", checkOut: "" },
                filters,
            ),
        ).toBe(
            "/search?q=Gramado&adults=2&children=0&rooms=1&minRating=4&bedTypes=KING",
        );
    });
});

describe("buildDestinationHref", () => {
    it("searches by city and state", () => {
        expect(buildDestinationHref({ city: "Gramado", state: "RS" })).toBe(
            "/search?city=Gramado&state=RS",
        );
    });
});

describe("buildRecentSearchHref", () => {
    it("rebuilds the saved search with its dates and filters", () => {
        const filters = Object.fromEntries(
            SEARCH_FILTER_KEYS.map((key) => [key, null]),
        );
        const href = buildRecentSearchHref({
            checkIn: "2026-12-12",
            checkOut: "2026-12-15",
            filters: {
                ...filters,
                city: "Gramado",
                state: "RS",
                adults: 2,
                children: 0,
                rooms: 1,
                accessible: true,
                amenityIds: [
                    "00000000-0000-4000-8000-000000000001",
                    "00000000-0000-4000-8000-000000000002",
                ],
            },
        });

        expect(readQuery(href)).toEqual({
            city: "Gramado",
            state: "RS",
            adults: "2",
            children: "0",
            rooms: "1",
            accessible: "true",
            amenityIds:
                "00000000-0000-4000-8000-000000000001,00000000-0000-4000-8000-000000000002",
            checkIn: "2026-12-12",
            checkOut: "2026-12-15",
        });
        expect(searchQuerySchema.safeParse(readQuery(href)).success).toBe(true);
    });

    it("ignores missing filters", () => {
        expect(
            buildRecentSearchHref({
                checkIn: "2026-12-12",
                checkOut: "2026-12-15",
                filters: undefined,
            }),
        ).toBe("/search?checkIn=2026-12-12&checkOut=2026-12-15");
    });
});
