import { describe, expect, it } from "vitest";
import { SEARCH_SORTS } from "../../../src/constants/search.js";
import {
    buildActiveFilterChips,
    buildClearFiltersHref,
    buildFilterFormValues,
    buildFilteredSearchHref,
    pickPanelFilters,
    roundCoordinate,
} from "../../../src/modules/search/search-filters.js";
import {
    buildSearchPageHref,
    parseSearchParams,
} from "../../../src/modules/search/search-query.js";

const AMENITY_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_AMENITY_ID = "22222222-2222-4222-8222-222222222222";
const AMENITIES = [
    { id: AMENITY_ID, name: "Piscina" },
    { id: OTHER_AMENITY_ID, name: "Wi-Fi" },
];
const STAY = Object.freeze({
    q: "Gramado",
    checkIn: "2027-01-05",
    checkOut: "2027-01-10",
});

function parseQuery(params) {
    const parsed = parseSearchParams(params);
    expect(parsed.error).toBeNull();
    return parsed.query;
}

function readParams(href) {
    return new URLSearchParams(href.split("?")[1] ?? "");
}

function emptyValues(overrides = {}) {
    return { ...buildFilterFormValues(null), ...overrides };
}

function expectValidHref(href) {
    expect(parseSearchParams(readParams(href)).error).toBeNull();
}

describe("buildFilteredSearchHref", () => {
    const query = parseQuery({ ...STAY, page: "3", sort: SEARCH_SORTS.RATING });

    it.each([
        [
            "price",
            { minPrice: "200", maxPrice: "800.5" },
            "minPrice=200&maxPrice=800.5",
        ],
        ["rating", { minRating: "4" }, "minRating=4"],
        [
            "amenities",
            { amenityIds: [OTHER_AMENITY_ID, AMENITY_ID] },
            `amenityIds=${AMENITY_ID}%2C${OTHER_AMENITY_ID}`,
        ],
        ["accessibility", { accessible: true }, "accessible=true"],
        ["pets", { acceptsPets: true }, "acceptsPets=true"],
        [
            "bed types",
            { bedTypes: ["SINGLE", "DOUBLE"] },
            "bedTypes=DOUBLE%2CSINGLE",
        ],
        ["area", { minArea: "20", maxArea: "45" }, "minArea=20&maxArea=45"],
        [
            "distance",
            { lat: "-23.55", lng: "-46.633", radiusKm: "10" },
            "lat=-23.55&lng=-46.633&radiusKm=10",
        ],
    ])(
        "puts the %s filter in the URL and goes back to page 1",
        (_, values, expected) => {
            const href = buildFilteredSearchHref(query, emptyValues(values));

            expect(href).toBe(
                `/search?q=Gramado&checkIn=2027-01-05&checkOut=2027-01-10&adults=1&children=0&rooms=1&${expected}&sort=rating`,
            );
            expectValidHref(href);
        },
    );

    it("leaves out the price without stay dates", () => {
        const undated = parseQuery({ q: "Gramado" });

        const href = buildFilteredSearchHref(
            undated,
            emptyValues({ minPrice: "200", minRating: "3" }),
        );

        expect(href).toBe(
            "/search?q=Gramado&adults=1&children=0&rooms=1&minRating=3",
        );
    });

    it("leaves out the location without a radius", () => {
        const href = buildFilteredSearchHref(
            query,
            emptyValues({ lat: "-23.55", lng: "-46.633" }),
        );

        expect(readParams(href).has("lat")).toBe(false);
    });

    it("keeps the origin without a radius when sorting by distance", () => {
        const byDistance = parseQuery({
            ...STAY,
            lat: "-23.55",
            lng: "-46.633",
            sort: SEARCH_SORTS.DISTANCE,
        });

        const href = buildFilteredSearchHref(
            byDistance,
            buildFilterFormValues(byDistance),
        );

        expect(href).toBe(buildSearchPageHref(byDistance));
    });

    it("drops the distance sort when the location is removed", () => {
        const byDistance = parseQuery({
            ...STAY,
            lat: "-23.55",
            lng: "-46.633",
            sort: SEARCH_SORTS.DISTANCE,
        });

        const href = buildFilteredSearchHref(byDistance, emptyValues());

        expect(readParams(href).has("sort")).toBe(false);
        expectValidHref(href);
    });

    it("replaces the previous filters", () => {
        const filtered = parseQuery({ ...STAY, accessible: "true" });

        const href = buildFilteredSearchHref(
            filtered,
            emptyValues({ acceptsPets: true }),
        );

        expect(readParams(href).has("accessible")).toBe(false);
        expect(readParams(href).get("acceptsPets")).toBe("true");
    });
});

describe("buildFilterFormValues", () => {
    it("fills the panel from the query", () => {
        const query = parseQuery({
            ...STAY,
            minPrice: "200",
            minRating: "4",
            amenityIds: AMENITY_ID,
            accessible: "true",
            bedTypes: "KING",
            maxArea: "30",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "25",
        });

        expect(buildFilterFormValues(query)).toEqual({
            minPrice: "200.00",
            maxPrice: "",
            minRating: "4",
            amenityIds: [AMENITY_ID],
            accessible: true,
            acceptsPets: false,
            bedTypes: ["KING"],
            minArea: "",
            maxArea: "30.00",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "25",
        });
    });
});

describe("buildActiveFilterChips", () => {
    const query = parseQuery({
        ...STAY,
        minPrice: "200",
        maxPrice: "1500",
        minRating: "4",
        amenityIds: `${AMENITY_ID},${OTHER_AMENITY_ID}`,
        accessible: "true",
        acceptsPets: "true",
        bedTypes: "DOUBLE",
        minArea: "20",
        lat: "-23.55",
        lng: "-46.633",
        radiusKm: "10",
    });

    it("lists one chip per active filter", () => {
        const labels = buildActiveFilterChips(query, AMENITIES).map(
            (chip) => chip.label,
        );

        expect(labels).toEqual([
            "Preço: R$ 200,00 a R$ 1.500,00",
            "Nota a partir de 4",
            "Piscina",
            "Wi-Fi",
            "Acessível",
            "Aceita pets",
            "Cama: Casal",
            "Área: a partir de 20,00 m²",
            "Até 10 km de você",
        ]);
    });

    it("removes only its own filter", () => {
        const chips = buildActiveFilterChips(query, AMENITIES);
        const pool = chips.find((chip) => chip.label === "Piscina");
        const price = chips.find((chip) => chip.key === "price");
        const distance = chips.find((chip) => chip.key === "distance");

        expect(readParams(pool.href).get("amenityIds")).toBe(OTHER_AMENITY_ID);
        expect(readParams(price.href).has("minPrice")).toBe(false);
        expect(readParams(price.href).has("maxPrice")).toBe(false);
        expect(readParams(price.href).get("minRating")).toBe("4");
        expect(readParams(distance.href).has("lat")).toBe(false);
        chips.forEach((chip) => expectValidHref(chip.href));
    });

    it("labels an unknown amenity generically", () => {
        const [chip] = buildActiveFilterChips(
            parseQuery({ amenityIds: AMENITY_ID }),
            [],
        );

        expect(chip.label).toBe("Comodidade");
    });

    it("has no chips without filters or query", () => {
        expect(buildActiveFilterChips(parseQuery(STAY))).toEqual([]);
        expect(buildActiveFilterChips(null)).toEqual([]);
    });
});

describe("buildClearFiltersHref", () => {
    it("removes every filter and keeps the destination, dates and guests", () => {
        const query = parseQuery({
            ...STAY,
            adults: "2",
            minRating: "4",
            bedTypes: "KING",
            lat: "-23.55",
            lng: "-46.633",
            sort: SEARCH_SORTS.DISTANCE,
            page: "2",
        });

        expect(buildClearFiltersHref(query)).toBe(
            "/search?q=Gramado&checkIn=2027-01-05&checkOut=2027-01-10&adults=2&children=0&rooms=1",
        );
    });
});

describe("pickPanelFilters", () => {
    it("keeps only the panel filters", () => {
        const query = parseQuery({
            ...STAY,
            minRating: "4",
            accessible: "true",
        });

        expect(pickPanelFilters(query)).toEqual({
            minRating: 4,
            accessible: true,
        });
        expect(pickPanelFilters(null)).toEqual({});
    });
});

describe("pagination with filters", () => {
    it("keeps the filters on another page", () => {
        const query = parseQuery({ ...STAY, minRating: "4", bedTypes: "KING" });

        const params = readParams(buildSearchPageHref(query, { page: 2 }));

        expect(params.get("minRating")).toBe("4");
        expect(params.get("bedTypes")).toBe("KING");
        expect(params.get("page")).toBe("2");
    });
});

describe("roundCoordinate", () => {
    it("rounds to three decimal places", () => {
        expect(roundCoordinate(-23.550519)).toBe(-23.551);
        expect(roundCoordinate(-46.633309)).toBe(-46.633);
    });
});
