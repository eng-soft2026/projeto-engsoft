import { describe, expect, it } from "vitest";
import { SEARCH_SORTS } from "../../../src/constants/search.js";
import { parseSearchParams } from "../../../src/modules/search/search-query.js";
import {
    buildSortOptions,
    buildSortedSearchHref,
    hasSearchOrigin,
    isPriceSort,
    readSearchSort,
} from "../../../src/modules/search/search-sort.js";

const BASE_URL = "/search?q=Gramado&adults=1&children=0&rooms=1";

function readHref(href) {
    const url = new URL(href, "http://localhost");
    return {
        path: url.pathname,
        params: Object.fromEntries(url.searchParams),
    };
}

function parseQuery(params) {
    return parseSearchParams(params).query;
}

describe("readSearchSort", () => {
    it("defaults to relevance", () => {
        expect(readSearchSort(parseQuery({ q: "Gramado" }))).toBe(
            SEARCH_SORTS.RELEVANCE,
        );
        expect(readSearchSort(undefined)).toBe(SEARCH_SORTS.RELEVANCE);
    });

    it("reads the sort from the query", () => {
        expect(
            readSearchSort(parseQuery({ q: "Gramado", sort: "rating" })),
        ).toBe(SEARCH_SORTS.RATING);
    });
});

describe("isPriceSort and hasSearchOrigin", () => {
    it("recognizes price sorts", () => {
        expect(isPriceSort(SEARCH_SORTS.PRICE_ASC)).toBe(true);
        expect(isPriceSort(SEARCH_SORTS.PRICE_DESC)).toBe(true);
        expect(isPriceSort(SEARCH_SORTS.RATING)).toBe(false);
    });

    it("requires both coordinates for an origin", () => {
        expect(hasSearchOrigin({ lat: -23.5, lng: -46.6 })).toBe(true);
        expect(hasSearchOrigin({ lat: -23.5 })).toBe(false);
        expect(hasSearchOrigin(undefined)).toBe(false);
    });
});

describe("buildSortOptions", () => {
    it("lists every sort with relevance first", () => {
        const options = buildSortOptions(parseQuery({ q: "Gramado" }));

        expect(options.map((option) => option.label)).toEqual([
            "Relevância",
            "Menor preço",
            "Maior preço",
            "Melhor avaliação",
            "Distância",
        ]);
    });

    it("disables price sorts without dates", () => {
        const options = buildSortOptions(parseQuery({ q: "Gramado" }));
        const disabled = options
            .filter((option) => option.isDisabled)
            .map((option) => option.value);

        expect(disabled).toEqual([
            SEARCH_SORTS.PRICE_ASC,
            SEARCH_SORTS.PRICE_DESC,
        ]);
    });

    it("enables price sorts with dates", () => {
        const options = buildSortOptions(
            parseQuery({
                q: "Gramado",
                checkIn: "2027-01-05",
                checkOut: "2027-01-10",
            }),
        );

        expect(options.every((option) => !option.isDisabled)).toBe(true);
    });
});

describe("buildSortedSearchHref", () => {
    it("puts the sort in the URL and returns to page 1", () => {
        const query = parseQuery({ q: "Gramado", minRating: "4" });

        expect(
            readHref(buildSortedSearchHref(query, SEARCH_SORTS.RATING)),
        ).toEqual(readHref(`${BASE_URL}&minRating=4&sort=rating`));
    });

    it("omits the default relevance sort", () => {
        const query = parseQuery({ q: "Gramado", sort: "rating" });

        expect(
            readHref(buildSortedSearchHref(query, SEARCH_SORTS.RELEVANCE)),
        ).toEqual(readHref(BASE_URL));
    });

    it("adds the given origin for the distance sort", () => {
        const query = parseQuery({ q: "Gramado" });

        expect(
            readHref(
                buildSortedSearchHref(query, SEARCH_SORTS.DISTANCE, {
                    lat: "-23.55",
                    lng: "-46.633",
                }),
            ),
        ).toEqual(readHref(`${BASE_URL}&lat=-23.55&lng=-46.633&sort=distance`));
    });

    it("reuses the origin of the radius filter for the distance sort", () => {
        const query = parseQuery({
            q: "Gramado",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "10",
        });

        expect(
            readHref(buildSortedSearchHref(query, SEARCH_SORTS.DISTANCE)),
        ).toEqual(
            readHref(
                `${BASE_URL}&lat=-23.55&lng=-46.633&radiusKm=10&sort=distance`,
            ),
        );
    });

    it("drops an origin without radius when leaving the distance sort", () => {
        const query = parseQuery({
            q: "Gramado",
            lat: "-23.55",
            lng: "-46.633",
            sort: "distance",
        });

        expect(
            readHref(buildSortedSearchHref(query, SEARCH_SORTS.RATING)),
        ).toEqual(readHref(`${BASE_URL}&sort=rating`));
    });

    it("keeps the radius filter when leaving the distance sort", () => {
        const query = parseQuery({
            q: "Gramado",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "10",
            sort: "distance",
        });

        expect(
            readHref(buildSortedSearchHref(query, SEARCH_SORTS.RELEVANCE)),
        ).toEqual(readHref(`${BASE_URL}&lat=-23.55&lng=-46.633&radiusKm=10`));
    });
});
