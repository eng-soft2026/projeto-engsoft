import { describe, expect, it } from "vitest";
import { searchQuerySchema } from "../../src/schemas/search-schemas.js";

function parse(query) {
    return searchQuerySchema.safeParse(query);
}

describe("searchQuerySchema", () => {
    it("applies the defaults to an empty query", () => {
        expect(searchQuerySchema.parse({})).toEqual({
            adults: 1,
            children: 0,
            rooms: 1,
            sort: "relevance",
        });
    });

    it("trims the text, drops blank values and upper-cases the state", () => {
        expect(
            searchQuerySchema.parse({
                q: "  Hotel Mar ",
                city: " ",
                neighborhood: "Gonzaga",
                state: "sp",
                adults: "2",
                children: "1",
                rooms: "2",
                checkIn: "2026-12-10",
                checkOut: "2026-12-12",
            }),
        ).toEqual({
            q: "Hotel Mar",
            neighborhood: "Gonzaga",
            state: "SP",
            adults: 2,
            children: 1,
            rooms: 2,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            sort: "relevance",
        });
    });

    it.each([
        ["an unknown state", { state: "XX" }],
        ["a text over 150 characters", { q: "a".repeat(151) }],
        ["only check-in", { checkIn: "2026-12-10" }],
        ["only check-out", { checkOut: "2026-12-12" }],
        [
            "check-out before check-in",
            { checkIn: "2026-12-12", checkOut: "2026-12-10" },
        ],
        [
            "check-out equal to check-in",
            { checkIn: "2026-12-10", checkOut: "2026-12-10" },
        ],
        ["an invalid date", { checkIn: "2026-02-30", checkOut: "2026-03-02" }],
        ["no adult", { adults: "0" }],
        ["negative children", { children: "-1" }],
        ["a fractional room count", { rooms: "1.5" }],
        ["more than 20 rooms", { adults: "30", rooms: "21" }],
        ["more rooms than guests", { adults: "1", rooms: "2" }],
        ["more than 50 adults", { adults: "51" }],
    ])("refuses %s", (name, query) => {
        expect(parse(query).success).toBe(false);
    });

    it("accepts children filling the rooms", () => {
        expect(parse({ adults: "1", children: "1", rooms: "2" }).success).toBe(
            true,
        );
    });
});

describe("searchQuerySchema filters", () => {
    const AMENITY_A = "11111111-1111-4111-8111-111111111111";
    const AMENITY_B = "22222222-2222-4222-8222-222222222222";
    const STAY = Object.freeze({
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
    });

    it("normalizes every filter", () => {
        expect(
            searchQuerySchema.parse({
                ...STAY,
                minPrice: "100",
                maxPrice: "350.5",
                minRating: "4.5",
                amenityIds: `${AMENITY_B}, ${AMENITY_A},${AMENITY_B}`,
                accessible: "true",
                acceptsPets: "true",
                bedTypes: "QUEEN,DOUBLE",
                minArea: "20",
                maxArea: "45.5",
                lat: "-23.9608",
                lng: "-46.3336",
                radiusKm: "10",
            }),
        ).toEqual({
            ...STAY,
            adults: 1,
            children: 0,
            rooms: 1,
            minPrice: "100.00",
            maxPrice: "350.50",
            minRating: 4.5,
            amenityIds: [AMENITY_A, AMENITY_B],
            accessible: true,
            acceptsPets: true,
            bedTypes: ["DOUBLE", "QUEEN"],
            minArea: "20.00",
            maxArea: "45.50",
            lat: -23.9608,
            lng: -46.3336,
            radiusKm: 10,
            sort: "relevance",
        });
    });

    it("drops false flags and blank lists", () => {
        expect(
            searchQuerySchema.parse({
                accessible: "false",
                acceptsPets: "",
                amenityIds: " , ",
                bedTypes: "",
            }),
        ).toEqual({ adults: 1, children: 0, rooms: 1, sort: "relevance" });
    });

    it("accepts equal price and area bounds", () => {
        expect(
            parse({
                ...STAY,
                minPrice: "200",
                maxPrice: "200.00",
                minArea: "30",
                maxArea: "30",
            }).success,
        ).toBe(true);
    });

    it.each([
        ["a price without dates", { minPrice: "100" }],
        ["a zero price", { ...STAY, maxPrice: "0" }],
        ["a negative price", { ...STAY, minPrice: "-10" }],
        ["a price with 3 decimals", { ...STAY, minPrice: "10.123" }],
        [
            "a minimum price over the maximum",
            { ...STAY, minPrice: "300", maxPrice: "200" },
        ],
        ["a rating under 1", { minRating: "0.5" }],
        ["a rating over 5", { minRating: "6" }],
        ["a non-numeric rating", { minRating: "alta" }],
        ["an invalid amenity id", { amenityIds: "wifi" }],
        [
            "more than 20 amenities",
            {
                amenityIds: Array.from(
                    { length: 21 },
                    (value, index) =>
                        `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
                ).join(","),
            },
        ],
        ["an invalid flag", { accessible: "sim" }],
        ["an unknown bed type", { bedTypes: "BUNK" }],
        ["a zero area", { minArea: "0" }],
        ["a minimum area over the maximum", { minArea: "50", maxArea: "40" }],
        ["a latitude outside Brazil", { lat: "40", lng: "-46", radiusKm: 5 }],
        ["a longitude outside Brazil", { lat: "-23", lng: "10", radiusKm: 5 }],
        ["a radius under 1 km", { lat: "-23", lng: "-46", radiusKm: "0.5" }],
        ["a radius over 200 km", { lat: "-23", lng: "-46", radiusKm: "201" }],
        ["a radius without a point", { radiusKm: "10" }],
        ["a point without a radius", { lat: "-23", lng: "-46" }],
    ])("refuses %s", (name, query) => {
        expect(parse(query).success).toBe(false);
    });
});

describe("searchQuerySchema sort", () => {
    const STAY = Object.freeze({
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
    });

    it("defaults a blank sort to relevance", () => {
        expect(searchQuerySchema.parse({ sort: " " }).sort).toBe("relevance");
    });

    it.each([
        ["relevance", {}],
        ["rating", {}],
        ["price_asc", STAY],
        ["price_desc", STAY],
        ["distance", { lat: "-23.96", lng: "-46.33", radiusKm: "10" }],
    ])("accepts %s", (sort, query) => {
        expect(searchQuerySchema.parse({ ...query, sort }).sort).toBe(sort);
    });

    it("sorts by distance from a point without a radius", () => {
        expect(
            searchQuerySchema.parse({
                sort: "distance",
                lat: "-23.96",
                lng: "-46.33",
            }),
        ).toMatchObject({ sort: "distance", lat: -23.96, lng: -46.33 });
    });

    it.each([
        ["an unknown sort", { sort: "cheapest" }],
        ["a price sort without dates", { sort: "price_asc" }],
        ["a descending price sort without dates", { sort: "price_desc" }],
        ["a distance sort without a point", { sort: "distance" }],
        [
            "a distance sort with only the latitude",
            { sort: "distance", lat: "-23.96" },
        ],
        [
            "a distance sort with a radius but no point",
            { sort: "distance", radiusKm: "10" },
        ],
        [
            "a point without a radius on another sort",
            { sort: "rating", lat: "-23.96", lng: "-46.33" },
        ],
    ])("refuses %s", (name, query) => {
        expect(parse(query).success).toBe(false);
    });
});
