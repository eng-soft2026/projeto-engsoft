import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { ERROR_CODES, ValidationError } from "../../src/lib/errors.js";
import {
    canHostParty,
    createSearchService,
} from "../../src/services/search-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const NOW = "2026-12-02T15:00:00.000Z";

function buildRooms(...capacities) {
    return capacities.map((maxGuests, index) => ({
        id: `room-${index + 1}`,
        roomType: { maxGuests },
    }));
}

function buildUnit(id, rooms = buildRooms(2)) {
    return {
        id,
        name: `Unidade ${id}`,
        hotel: { id: `hotel-${id}`, name: `Hotel ${id}`, category: "Pousada" },
        address: {
            neighborhood: "Centro",
            city: "Santos",
            state: "SP",
            latitude: new Decimal("-23.960833"),
            longitude: null,
        },
        images: [{ url: `https://img/${id}.jpg`, width: 800, height: 600 }],
        rooms,
    };
}

const DEFAULT_QUERY = Object.freeze({
    adults: 1,
    children: 0,
    rooms: 1,
});

function createService(units = [buildUnit("a")], overrides = {}, metrics = {}) {
    const searchRepository = {
        findCandidateUnits: vi.fn().mockResolvedValue(units),
        countImpressionsByUnit: vi
            .fn()
            .mockResolvedValue(metrics.impressions ?? []),
        countClicksByUnit: vi.fn().mockResolvedValue(metrics.clicks ?? []),
        countCompletedStaysByRoom: vi
            .fn()
            .mockResolvedValue(metrics.rooms ?? []),
        countFavoritesByHotel: vi
            .fn()
            .mockResolvedValue(metrics.favorites ?? []),
        countFavoritesByRoom: vi
            .fn()
            .mockResolvedValue(metrics.roomFavorites ?? []),
    };
    const availabilityService = { assertBookableDates: vi.fn() };
    const searchCache = {
        read: vi.fn().mockResolvedValue({ isHit: false }),
        write: vi.fn().mockResolvedValue(undefined),
    };
    const searchHistoryService = {
        recordSearch: vi.fn().mockResolvedValue(null),
    };
    const pricingService = {
        quoteStay: vi.fn(async ({ roomIds }) => ({
            rooms: roomIds.map((roomId) => ({
                roomId,
                totalPrice: metrics.prices?.[roomId] ?? "100.00",
            })),
        })),
    };
    const reviewRepository = {
        listScoresByUnits: vi.fn().mockResolvedValue(metrics.reviews ?? []),
    };
    const clock = createFakeClock(NOW);
    const service = createSearchService({
        searchRepository,
        availabilityService,
        searchCache,
        searchHistoryService,
        pricingService,
        reviewRepository,
        clock: clock.now,
        ...overrides,
    });
    return {
        service,
        searchRepository,
        availabilityService,
        searchCache,
        searchHistoryService,
        pricingService,
        reviewRepository,
    };
}

function buildReview(unitId, overallScore) {
    return { overallScore, reservationRoom: { room: { unitId } } };
}

describe("canHostParty", () => {
    it.each([
        ["one room for two", [2], { roomCount: 1, guests: 2 }, true],
        ["one room too small", [2], { roomCount: 1, guests: 3 }, false],
        ["fewer rooms than asked", [4], { roomCount: 2, guests: 2 }, false],
        [
            "the largest rooms together",
            [1, 4, 2],
            { roomCount: 2, guests: 6 },
            true,
        ],
        [
            "the largest rooms still too small",
            [1, 4, 2],
            { roomCount: 2, guests: 7 },
            false,
        ],
    ])("%s", (name, capacities, party, expected) => {
        expect(canHostParty(buildRooms(...capacities), party)).toBe(expected);
    });
});

describe("SearchService.search", () => {
    it("passes the text filters without dates and presents unit cards", async () => {
        const { service, searchRepository, availabilityService } =
            createService();

        const result = await service.search({
            ...DEFAULT_QUERY,
            q: "Mar",
            city: "Santos",
            state: "SP",
            neighborhood: "Centro",
        });

        expect(searchRepository.findCandidateUnits).toHaveBeenCalledWith(
            { q: "Mar", city: "Santos", state: "SP", neighborhood: "Centro" },
            null,
        );
        expect(availabilityService.assertBookableDates).not.toHaveBeenCalled();
        expect(result).toEqual({
            items: [
                {
                    unitId: "a",
                    unitName: "Unidade a",
                    hotel: {
                        id: "hotel-a",
                        name: "Hotel a",
                        category: "Pousada",
                    },
                    location: {
                        neighborhood: "Centro",
                        city: "Santos",
                        state: "SP",
                        latitude: "-23.960833",
                        longitude: null,
                    },
                    coverImage: {
                        url: "https://img/a.jpg",
                        width: 800,
                        height: 600,
                    },
                    availableRoomCount: 1,
                    price: null,
                    originalPrice: null,
                    rating: { average: null, count: 0 },
                },
            ],
            page: 1,
            pageSize: 20,
            total: 1,
            searchId: null,
        });
    });

    it("checks the dates and searches only free rooms of the stay", async () => {
        const { service, searchRepository, availabilityService } =
            createService();

        await service.search({
            ...DEFAULT_QUERY,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        });

        expect(availabilityService.assertBookableDates).toHaveBeenCalledWith({
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        });
        expect(searchRepository.findCandidateUnits).toHaveBeenCalledWith(
            {},
            {
                range: {
                    checkIn: new Date("2026-12-10T00:00:00.000Z"),
                    checkOut: new Date("2026-12-12T00:00:00.000Z"),
                },
                now: new Date(NOW),
            },
        );
    });

    it("stops on invalid dates before reading the database", async () => {
        const { service, searchRepository } = createService(undefined, {
            availabilityService: {
                assertBookableDates: () => {
                    throw new ValidationError(
                        "invalid",
                        ERROR_CODES.INVALID_BOOKING_PERIOD,
                    );
                },
            },
        });

        await expect(
            service.search({
                ...DEFAULT_QUERY,
                checkIn: "2028-12-10",
                checkOut: "2028-12-12",
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_PERIOD });
        expect(searchRepository.findCandidateUnits).not.toHaveBeenCalled();
    });

    it("drops units that cannot host the guests in the asked rooms", async () => {
        const { service } = createService([
            buildUnit("small", buildRooms(2)),
            buildUnit("two-rooms", buildRooms(2, 2)),
            buildUnit("empty", []),
        ]);

        const result = await service.search({
            adults: 3,
            children: 1,
            rooms: 2,
        });

        expect(result.items.map((item) => item.unitId)).toEqual(["two-rooms"]);
        expect(result.total).toBe(1);
    });

    it("counts children as guests", async () => {
        const { service } = createService([buildUnit("a", buildRooms(2))]);

        const result = await service.search({
            adults: 2,
            children: 1,
            rooms: 1,
        });

        expect(result.total).toBe(0);
    });

    it("paginates after filtering", async () => {
        const units = ["a", "b", "c", "d", "e"].map((id) => buildUnit(id));
        const { service } = createService(units);

        const result = await service.search(DEFAULT_QUERY, {
            page: 2,
            pageSize: 2,
        });

        expect(result.items.map((item) => item.unitId)).toEqual(["c", "d"]);
        expect(result).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    });

    it("orders units by relevance and keeps the base order on ties", async () => {
        const units = ["a", "b", "c", "d"].map((id) => buildUnit(id));
        const { service, searchRepository } = createService(
            units,
            {},
            {
                impressions: [
                    { unitId: "b", _count: { _all: 10 } },
                    { unitId: "c", _count: { _all: 10 } },
                ],
                clicks: [{ unitId: "b", _count: { _all: 5 } }],
                rooms: [
                    { unitId: "c", _count: { reservations: 2 } },
                    { unitId: "c", _count: { reservations: 1 } },
                    { unitId: "a", _count: { reservations: 0 } },
                ],
            },
        );

        const result = await service.search(DEFAULT_QUERY);

        expect(result.items.map((item) => item.unitId)).toEqual([
            "c",
            "b",
            "a",
            "d",
        ]);
        expect(searchRepository.countImpressionsByUnit).toHaveBeenCalledWith([
            "a",
            "b",
            "c",
            "d",
        ]);
    });

    it("counts the hotel favorites for every unit of the hotel", async () => {
        const units = ["a", "b"].map((id) => buildUnit(id));
        const { service, searchRepository } = createService(
            units,
            {},
            {
                impressions: [
                    { unitId: "a", _count: { _all: 4 } },
                    { unitId: "b", _count: { _all: 4 } },
                ],
                favorites: [{ hotelId: "hotel-b", _count: { _all: 2 } }],
            },
        );

        const result = await service.search(DEFAULT_QUERY);

        expect(result.items.map((item) => item.unitId)).toEqual(["b", "a"]);
        expect(searchRepository.countFavoritesByHotel).toHaveBeenCalledWith([
            "hotel-a",
            "hotel-b",
        ]);
    });

    it("adds the room favorites to the unit of each room", async () => {
        const units = ["a", "b"].map((id) => buildUnit(id));
        const { service, searchRepository } = createService(
            units,
            {},
            {
                impressions: [
                    { unitId: "a", _count: { _all: 4 } },
                    { unitId: "b", _count: { _all: 4 } },
                ],
                roomFavorites: [
                    { unitId: "a", _count: { favorites: 0 } },
                    { unitId: "b", _count: { favorites: 1 } },
                    { unitId: "b", _count: { favorites: 2 } },
                ],
            },
        );

        const result = await service.search(DEFAULT_QUERY);

        expect(result.items.map((item) => item.unitId)).toEqual(["b", "a"]);
        expect(searchRepository.countFavoritesByRoom).toHaveBeenCalledWith([
            "a",
            "b",
        ]);
    });

    it("ranks only the units that host the party and skips metrics when none do", async () => {
        const { service, searchRepository } = createService([
            buildUnit("small", buildRooms(1)),
        ]);

        const result = await service.search({
            adults: 2,
            children: 0,
            rooms: 1,
        });

        expect(result.items).toEqual([]);
        expect(searchRepository.countImpressionsByUnit).not.toHaveBeenCalled();
        expect(searchRepository.countClicksByUnit).not.toHaveBeenCalled();
        expect(
            searchRepository.countCompletedStaysByRoom,
        ).not.toHaveBeenCalled();
        expect(searchRepository.countFavoritesByHotel).not.toHaveBeenCalled();
        expect(searchRepository.countFavoritesByRoom).not.toHaveBeenCalled();
    });

    it("returns a null cover and location when missing", async () => {
        const unit = { ...buildUnit("a"), images: [], address: null };
        const { service } = createService([unit]);

        const [card] = (await service.search(DEFAULT_QUERY)).items;

        expect(card.coverImage).toBeNull();
        expect(card.location).toBeNull();
    });

    describe("filters", () => {
        const STAY_QUERY = Object.freeze({
            ...DEFAULT_QUERY,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        });

        function buildUnitWithRooms(id, roomIds) {
            return buildUnit(
                id,
                roomIds.map((roomId) => ({
                    id: roomId,
                    roomType: { maxGuests: 2 },
                })),
            );
        }

        function locateUnit(unit, latitude, longitude) {
            return {
                ...unit,
                address: {
                    ...unit.address,
                    latitude: latitude === null ? null : new Decimal(latitude),
                    longitude:
                        longitude === null ? null : new Decimal(longitude),
                },
            };
        }

        it("passes the room, amenity and pet filters to the candidate query", async () => {
            const { service, searchRepository } = createService();

            await service.search({
                ...DEFAULT_QUERY,
                amenityIds: ["amenity-1", "amenity-2"],
                acceptsPets: true,
                accessible: true,
                bedTypes: ["DOUBLE", "KING"],
                minArea: "20.00",
                maxArea: "40.00",
            });

            expect(searchRepository.findCandidateUnits).toHaveBeenCalledWith(
                {
                    amenityIds: ["amenity-1", "amenity-2"],
                    acceptsPets: true,
                    accessible: true,
                    bedTypes: ["DOUBLE", "KING"],
                    minArea: "20.00",
                    maxArea: "40.00",
                },
                null,
            );
        });

        it("prices the stay with one quote for every candidate room", async () => {
            const { service, pricingService } = createService(
                [
                    buildUnitWithRooms("a", ["a-1", "a-2"]),
                    buildUnitWithRooms("b", ["b-1"]),
                ],
                {},
                {
                    prices: {
                        "a-1": "300.00",
                        "a-2": "250.50",
                        "b-1": "90.00",
                    },
                },
            );

            const result = await service.search(STAY_QUERY);

            expect(pricingService.quoteStay).toHaveBeenCalledTimes(1);
            expect(pricingService.quoteStay).toHaveBeenCalledWith({
                roomIds: ["a-1", "a-2", "b-1"],
                checkIn: "2026-12-10",
                checkOut: "2026-12-12",
            });
            expect(
                result.items.map(({ unitId, price }) => [unitId, price]),
            ).toEqual([
                ["a", "250.50"],
                ["b", "90.00"],
            ]);
        });

        it("shows the discounted price and the price without the promotion", async () => {
            const pricingService = {
                quoteStay: vi.fn(async () => ({
                    rooms: [
                        {
                            roomId: "a-1",
                            subtotalAmount: "200.00",
                            discountAmount: "40.00",
                            totalPrice: "176.00",
                        },
                        {
                            roomId: "a-2",
                            subtotalAmount: "190.00",
                            discountAmount: "0.00",
                            totalPrice: "209.00",
                        },
                        {
                            roomId: "b-1",
                            subtotalAmount: "300.00",
                            discountAmount: "0.00",
                            totalPrice: "330.00",
                        },
                    ],
                })),
            };
            const { service } = createService(
                [
                    buildUnitWithRooms("a", ["a-1", "a-2"]),
                    buildUnitWithRooms("b", ["b-1"]),
                ],
                { pricingService },
            );

            const result = await service.search(STAY_QUERY);

            expect(
                result.items.map(({ unitId, price, originalPrice }) => [
                    unitId,
                    price,
                    originalPrice,
                ]),
            ).toEqual([
                ["a", "176.00", "220.00"],
                ["b", "330.00", null],
            ]);
        });

        it("skips pricing without dates or candidates", async () => {
            const withoutDates = createService();
            const withoutRooms = createService([]);

            await withoutDates.service.search(DEFAULT_QUERY);
            await withoutRooms.service.search(STAY_QUERY);

            expect(
                withoutDates.pricingService.quoteStay,
            ).not.toHaveBeenCalled();
            expect(
                withoutRooms.pricingService.quoteStay,
            ).not.toHaveBeenCalled();
        });

        it.each([
            ["a minimum", { minPrice: "100.00" }, ["mid", "high"]],
            ["a maximum", { maxPrice: "200.00" }, ["low", "mid"]],
            [
                "both bounds, inclusive",
                { minPrice: "150.00", maxPrice: "150.00" },
                ["mid"],
            ],
        ])("filters the stay price by %s", async (name, bounds, expected) => {
            const { service } = createService(
                [
                    buildUnitWithRooms("low", ["low-1"]),
                    buildUnitWithRooms("mid", ["mid-1"]),
                    buildUnitWithRooms("high", ["high-1"]),
                ],
                {},
                {
                    prices: {
                        "low-1": "99.99",
                        "mid-1": "150.00",
                        "high-1": "200.01",
                    },
                },
            );

            const result = await service.search({ ...STAY_QUERY, ...bounds });

            expect(result.items.map((item) => item.unitId)).toEqual(expected);
        });

        it("keeps a unit when its cheapest room fits the price range", async () => {
            const { service } = createService(
                [buildUnitWithRooms("a", ["a-1", "a-2"])],
                {},
                { prices: { "a-1": "500.00", "a-2": "120.00" } },
            );

            const result = await service.search({
                ...STAY_QUERY,
                maxPrice: "150.00",
            });

            expect(result.items).toHaveLength(1);
            expect(result.items[0].price).toBe("120.00");
        });

        it("drops units without a rating when a minimum rating is asked", async () => {
            const { service, searchRepository } = createService();

            const result = await service.search({
                ...DEFAULT_QUERY,
                minRating: 4,
            });

            expect(result.items).toEqual([]);
            expect(
                searchRepository.countImpressionsByUnit,
            ).not.toHaveBeenCalled();
        });

        it("keeps only located units inside the radius and narrows the query by a box", async () => {
            const units = [
                locateUnit(buildUnit("near"), "-23.967", "-46.333"),
                locateUnit(buildUnit("outside"), "-23.95", "-46.0"),
                locateUnit(buildUnit("unlocated"), null, null),
            ];
            const { service, searchRepository } = createService(units);

            const result = await service.search({
                ...DEFAULT_QUERY,
                lat: -23.9608,
                lng: -46.3336,
                radiusKm: 10,
            });

            expect(result.items.map((item) => item.unitId)).toEqual(["near"]);
            const [filters] = searchRepository.findCandidateUnits.mock.calls[0];
            expect(filters.bounds.minLatitude).toBeLessThan(-23.9608);
            expect(filters.bounds.maxLatitude).toBeGreaterThan(-23.9608);
            expect(filters.bounds.minLongitude).toBeLessThan(-46.3336);
            expect(filters.bounds.maxLongitude).toBeGreaterThan(-46.3336);
        });

        it("combines the price, radius and party filters", async () => {
            const units = [
                locateUnit(
                    buildUnitWithRooms("match", ["match-1"]),
                    "-23.96",
                    "-46.33",
                ),
                locateUnit(
                    buildUnitWithRooms("expensive", ["expensive-1"]),
                    "-23.96",
                    "-46.33",
                ),
                locateUnit(
                    buildUnitWithRooms("far", ["far-1"]),
                    "-22.90",
                    "-43.17",
                ),
            ];
            const { service, pricingService } = createService(
                units,
                {},
                {
                    prices: {
                        "match-1": "180.00",
                        "expensive-1": "900.00",
                        "far-1": "100.00",
                    },
                },
            );

            const result = await service.search({
                ...STAY_QUERY,
                adults: 2,
                maxPrice: "200.00",
                lat: -23.96,
                lng: -46.33,
                radiusKm: 5,
            });

            expect(result.items.map((item) => item.unitId)).toEqual(["match"]);
            expect(pricingService.quoteStay).toHaveBeenCalledWith(
                expect.objectContaining({
                    roomIds: ["match-1", "expensive-1"],
                }),
            );
        });
    });

    describe("sort", () => {
        const STAY_QUERY = Object.freeze({
            ...DEFAULT_QUERY,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        });

        function buildPricedUnit(id) {
            return buildUnit(id, [
                { id: `${id}-1`, roomType: { maxGuests: 2 } },
            ]);
        }

        function createPricedService(prices) {
            const units = Object.keys(prices).map(buildPricedUnit);
            const pricingService = {
                quoteStay: vi.fn(async ({ roomIds }) => ({
                    rooms: roomIds
                        .filter((roomId) => prices[roomId.slice(0, -2)])
                        .map((roomId) => ({
                            roomId,
                            totalPrice: prices[roomId.slice(0, -2)],
                        })),
                })),
            };
            return createService(units, { pricingService });
        }

        function placeUnit(id, latitude, longitude) {
            const unit = buildUnit(id);
            return {
                ...unit,
                address: {
                    ...unit.address,
                    latitude: latitude === null ? null : new Decimal(latitude),
                    longitude:
                        longitude === null ? null : new Decimal(longitude),
                },
            };
        }

        const PRICES = Object.freeze({
            a: "300.00",
            b: "200.00",
            c: "200.00",
            d: null,
            e: "1000.00",
        });

        it.each([
            ["price_asc", ["b", "c", "a", "e", "d"]],
            ["price_desc", ["e", "a", "b", "c", "d"]],
        ])(
            "orders by %s with ties in the base order and no price last",
            async (sort, expected) => {
                const { service, searchRepository } =
                    createPricedService(PRICES);

                const result = await service.search({ ...STAY_QUERY, sort });

                expect(result.items.map((item) => item.unitId)).toEqual(
                    expected,
                );
                expect(
                    searchRepository.countImpressionsByUnit,
                ).not.toHaveBeenCalled();
            },
        );

        it("keeps the order stable across pages", async () => {
            const { service } = createPricedService(PRICES);
            const query = { ...STAY_QUERY, sort: "price_asc" };

            const pages = await Promise.all(
                [1, 2, 3].map((page) =>
                    service.search(query, { page, pageSize: 2 }),
                ),
            );

            expect(
                pages.flatMap(({ items }) => items.map((item) => item.unitId)),
            ).toEqual(["b", "c", "a", "e", "d"]);
            expect(pages[2].total).toBe(5);
        });

        it("orders by the unit average rating and filters by the minimum", async () => {
            const units = ["a", "b", "c"].map((id) => buildUnit(id));
            const { service, reviewRepository } = createService(
                units,
                {},
                {
                    reviews: [
                        buildReview("a", 3),
                        buildReview("b", 5),
                        buildReview("b", 4),
                    ],
                },
            );

            const result = await service.search({
                ...DEFAULT_QUERY,
                sort: "rating",
                minRating: 3,
            });

            expect(result.items.map((item) => item.unitId)).toEqual(["b", "a"]);
            expect(result.items[0].rating).toEqual({ average: 4.5, count: 2 });
            expect(reviewRepository.listScoresByUnits).toHaveBeenCalledWith([
                "a",
                "b",
                "c",
            ]);
        });

        it("keeps the base order by rating while no unit has reviews", async () => {
            const units = ["a", "b", "c"].map((id) => buildUnit(id));
            const { service, searchRepository } = createService(units);

            const result = await service.search({
                ...DEFAULT_QUERY,
                sort: "rating",
            });

            expect(result.items.map((item) => item.unitId)).toEqual([
                "a",
                "b",
                "c",
            ]);
            expect(
                searchRepository.countImpressionsByUnit,
            ).not.toHaveBeenCalled();
        });

        it("orders by distance from the point, ties in the base order and unlocated last", async () => {
            const { service } = createService([
                placeUnit("unlocated", null, null),
                placeUnit("far", "-23.55", "-46.63"),
                placeUnit("near", "-23.967", "-46.333"),
                placeUnit("near-twin", "-23.967", "-46.333"),
                { ...buildUnit("no-address"), address: null },
            ]);

            const result = await service.search({
                ...DEFAULT_QUERY,
                sort: "distance",
                lat: -23.9608,
                lng: -46.3336,
            });

            expect(result.items.map((item) => item.unitId)).toEqual([
                "near",
                "near-twin",
                "far",
                "unlocated",
                "no-address",
            ]);
        });

        it("filters by radius and sorts by distance together", async () => {
            const { service, searchRepository } = createService([
                placeUnit("outside", "-23.55", "-46.63"),
                placeUnit("edge", "-23.99", "-46.30"),
                placeUnit("center", "-23.961", "-46.334"),
            ]);

            const result = await service.search({
                ...DEFAULT_QUERY,
                sort: "distance",
                lat: -23.9608,
                lng: -46.3336,
                radiusKm: 10,
            });

            expect(result.items.map((item) => item.unitId)).toEqual([
                "center",
                "edge",
            ]);
            expect(
                searchRepository.findCandidateUnits.mock.calls[0][0].bounds,
            ).toBeDefined();
        });
    });

    describe("cache", () => {
        it("stores the ordered cards on a miss", async () => {
            const { service, searchCache } = createService();

            const result = await service.search(DEFAULT_QUERY);

            expect(searchCache.read).toHaveBeenCalledWith(DEFAULT_QUERY);
            expect(searchCache.write).toHaveBeenCalledWith(
                DEFAULT_QUERY,
                result.items,
            );
        });

        it("skips the heavy query on a hit and paginates the cached cards", async () => {
            const cards = ["a", "b", "c"].map((unitId) => ({ unitId }));
            const { service, searchRepository, searchCache } = createService();
            searchCache.read.mockResolvedValue({ isHit: true, cards });

            const result = await service.search(DEFAULT_QUERY, {
                page: 2,
                pageSize: 2,
            });

            expect(searchRepository.findCandidateUnits).not.toHaveBeenCalled();
            expect(
                searchRepository.countImpressionsByUnit,
            ).not.toHaveBeenCalled();
            expect(searchCache.write).not.toHaveBeenCalled();
            expect(result).toMatchObject({
                items: [{ unitId: "c" }],
                page: 2,
                total: 3,
            });
        });

        it("validates the dates even on a hit", async () => {
            const { service, availabilityService, searchCache } =
                createService();
            searchCache.read.mockResolvedValue({ isHit: true, cards: [] });
            availabilityService.assertBookableDates.mockImplementation(() => {
                throw new ValidationError("Datas inválidas.");
            });

            await expect(
                service.search({
                    ...DEFAULT_QUERY,
                    checkIn: "2026-12-10",
                    checkOut: "2026-12-12",
                }),
            ).rejects.toBeInstanceOf(ValidationError);
        });
    });

    describe("history", () => {
        const user = { id: "user-1" };

        it("records the first page and returns its search id", async () => {
            const { service, searchHistoryService } = createService();
            searchHistoryService.recordSearch.mockResolvedValue("search-1");

            const result = await service.search(DEFAULT_QUERY, {}, { user });

            expect(searchHistoryService.recordSearch).toHaveBeenCalledWith(
                user,
                DEFAULT_QUERY,
            );
            expect(result.searchId).toBe("search-1");
        });

        it("does not record other pages", async () => {
            const { service, searchHistoryService } = createService();

            const result = await service.search(
                DEFAULT_QUERY,
                { page: 2, pageSize: 20 },
                { user },
            );

            expect(searchHistoryService.recordSearch).not.toHaveBeenCalled();
            expect(result.searchId).toBeNull();
        });
    });
});
