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
    };
    const availabilityService = { assertBookableDates: vi.fn() };
    const searchCache = {
        read: vi.fn().mockResolvedValue({ isHit: false }),
        write: vi.fn().mockResolvedValue(undefined),
    };
    const searchHistoryService = {
        recordSearch: vi.fn().mockResolvedValue(null),
    };
    const clock = createFakeClock(NOW);
    const service = createSearchService({
        searchRepository,
        availabilityService,
        searchCache,
        searchHistoryService,
        clock: clock.now,
        ...overrides,
    });
    return {
        service,
        searchRepository,
        availabilityService,
        searchCache,
        searchHistoryService,
    };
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
    });

    it("returns a null cover and location when missing", async () => {
        const unit = { ...buildUnit("a"), images: [], address: null };
        const { service } = createService([unit]);

        const [card] = (await service.search(DEFAULT_QUERY)).items;

        expect(card.coverImage).toBeNull();
        expect(card.location).toBeNull();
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
