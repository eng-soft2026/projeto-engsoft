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
