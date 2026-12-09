import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_SIZE } from "../../../src/constants/pagination.js";
import { SEARCH_SORTS } from "../../../src/constants/search.js";
import { SEARCH_FORM_DEFAULT_VALUES } from "../../../src/modules/search/search-form-schema.js";
import {
    buildSearchFormValues,
    buildSearchPageHref,
    formatResultCount,
    parseSearchParams,
} from "../../../src/modules/search/search-query.js";

const AMENITY_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function readParams(href) {
    return new URL(href, "http://localhost").searchParams;
}

describe("parseSearchParams", () => {
    it("fills the defaults for an empty search", () => {
        expect(parseSearchParams({})).toEqual({
            query: expect.objectContaining({
                adults: 1,
                children: 0,
                rooms: 1,
                sort: SEARCH_SORTS.RELEVANCE,
            }),
            pagination: { page: 1, pageSize: DEFAULT_PAGE_SIZE },
            error: null,
        });
    });

    it("treats missing parameters as an empty search", () => {
        expect(parseSearchParams(undefined).error).toBeNull();
    });

    it("reads the first value of a repeated parameter", () => {
        const { query } = parseSearchParams({ city: ["Santos", "Recife"] });

        expect(query.city).toBe("Santos");
    });

    it("accepts URLSearchParams", () => {
        const { query, pagination } = parseSearchParams(
            new URLSearchParams("q=Praia&page=2"),
        );

        expect(query.q).toBe("Praia");
        expect(pagination.page).toBe(2);
    });

    it("returns the first validation message for an invalid search", () => {
        expect(
            parseSearchParams({
                checkIn: "2027-01-10",
                checkOut: "2027-01-05",
            }),
        ).toEqual({
            query: null,
            pagination: null,
            error: "A data de check-out deve ser posterior à de check-in.",
        });
    });

    it("returns the message for an invalid page", () => {
        expect(parseSearchParams({ page: "0" }).error).toBe(
            "A página deve ser no mínimo 1.",
        );
    });
});

describe("buildSearchPageHref", () => {
    it("omits the default sort, the first page and the default page size", () => {
        const { query } = parseSearchParams({ q: "Praia" });

        expect(buildSearchPageHref(query)).toBe(
            "/search?q=Praia&adults=1&children=0&rooms=1",
        );
    });

    it("keeps a custom sort, page and page size", () => {
        const { query } = parseSearchParams({
            q: "Praia",
            checkIn: "2027-01-05",
            checkOut: "2027-01-10",
            sort: SEARCH_SORTS.PRICE_ASC,
        });
        const params = readParams(
            buildSearchPageHref(query, { page: 3, pageSize: 5 }),
        );

        expect(params.get("sort")).toBe(SEARCH_SORTS.PRICE_ASC);
        expect(params.get("page")).toBe("3");
        expect(params.get("pageSize")).toBe("5");
    });

    it("reproduces the same search after a round trip", () => {
        const original = parseSearchParams({
            q: "Praia",
            city: "Santos",
            state: "sp",
            checkIn: "2027-01-05",
            checkOut: "2027-01-10",
            adults: "3",
            children: "1",
            rooms: "2",
            amenityIds: AMENITY_ID,
            accessible: "true",
            minRating: "4",
            sort: SEARCH_SORTS.RATING,
            page: "2",
        });
        const href = buildSearchPageHref(original.query, original.pagination);

        expect(parseSearchParams(readParams(href))).toEqual(original);
    });
});

describe("buildSearchFormValues", () => {
    it("uses the form defaults without a valid search", () => {
        expect(buildSearchFormValues(null)).toBe(SEARCH_FORM_DEFAULT_VALUES);
    });

    it("fills the form from the search", () => {
        const { query } = parseSearchParams({
            q: "Praia",
            checkIn: "2027-01-05",
            checkOut: "2027-01-10",
            adults: "2",
        });

        expect(buildSearchFormValues(query)).toEqual({
            destination: "Praia",
            checkIn: "2027-01-05",
            checkOut: "2027-01-10",
            adults: 2,
            children: 0,
            rooms: 1,
        });
    });

    it("leaves the text and dates empty when the search has none", () => {
        expect(
            buildSearchFormValues({ adults: 1, children: 0, rooms: 1 }),
        ).toEqual({
            destination: "",
            checkIn: "",
            checkOut: "",
            adults: 1,
            children: 0,
            rooms: 1,
        });
    });
});

describe("formatResultCount", () => {
    it.each([
        [0, "0 hospedagens encontradas"],
        [1, "1 hospedagem encontrada"],
        [12, "12 hospedagens encontradas"],
    ])("formats %i results", (total, expected) => {
        expect(formatResultCount(total)).toBe(expected);
    });
});
