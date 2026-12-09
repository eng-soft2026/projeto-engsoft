import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import {
    OFFERS_LIMIT,
    POPULAR_DESTINATIONS_LIMIT,
    createHomeService,
    rankPopularDestinations,
} from "../../src/services/home-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const NOW = "2026-12-10T01:30:00.000Z";

const HOTEL = Object.freeze({
    id: "hotel-1",
    name: "Hotel Atlântico",
    category: "4 estrelas",
    images: [],
});

function buildOffer(overrides = {}) {
    return {
        id: "promo-1",
        name: "Verão",
        discountType: "PERCENTAGE",
        discountValue: new Decimal("15"),
        minimumNights: 2,
        stayFrom: new Date("2026-12-01T00:00:00.000Z"),
        stayUntil: new Date("2027-02-28T00:00:00.000Z"),
        validUntil: new Date("2027-01-31T00:00:00.000Z"),
        hotel: HOTEL,
        ...overrides,
    };
}

function buildRoom(id, city, state = "SP") {
    return { id, unit: { address: { city, state } } };
}

function buildRoomStays(...entries) {
    return entries.map(([roomId, total]) => ({
        roomId,
        _count: { _all: total },
    }));
}

function createService({ roomStays = [], rooms = [], offers = [] } = {}) {
    const homeRepository = {
        countCompletedStaysByRoom: vi.fn().mockResolvedValue(roomStays),
        findRoomCities: vi.fn().mockResolvedValue(rooms),
    };
    const promotionRepository = {
        listPublicOffers: vi.fn().mockResolvedValue(offers),
    };
    const clock = createFakeClock(NOW);
    return {
        service: createHomeService({
            homeRepository,
            promotionRepository,
            clock: clock.now,
        }),
        homeRepository,
        promotionRepository,
    };
}

describe("rankPopularDestinations", () => {
    it("sums check-ins per city and state and orders by the total", () => {
        const ranking = rankPopularDestinations([
            { city: "Santos", state: "SP", checkIns: 2 },
            { city: "Paraty", state: "RJ", checkIns: 3 },
            { city: "Santos", state: "SP", checkIns: 2 },
        ]);

        expect(ranking).toEqual([
            { city: "Santos", state: "SP", checkIns: 4 },
            { city: "Paraty", state: "RJ", checkIns: 3 },
        ]);
    });

    it("breaks ties by city and then state alphabetically", () => {
        const ranking = rankPopularDestinations([
            { city: "Ubatuba", state: "SP", checkIns: 1 },
            { city: "Bonito", state: "PE", checkIns: 1 },
            { city: "Bonito", state: "MS", checkIns: 1 },
            { city: "Águas de Lindóia", state: "SP", checkIns: 1 },
        ]);

        expect(ranking.map(({ city, state }) => `${city}/${state}`)).toEqual([
            "Águas de Lindóia/SP",
            "Bonito/MS",
            "Bonito/PE",
            "Ubatuba/SP",
        ]);
    });

    it("keeps cities with the same name in different states apart", () => {
        const ranking = rankPopularDestinations([
            { city: "Bonito", state: "MS", checkIns: 2 },
            { city: "Bonito", state: "PE", checkIns: 1 },
        ]);

        expect(ranking).toHaveLength(2);
    });

    it("caps the list at the limit", () => {
        const stays = Array.from(
            { length: POPULAR_DESTINATIONS_LIMIT + 2 },
            (_, index) => ({
                city: `Cidade ${String(index).padStart(2, "0")}`,
                state: "SP",
                checkIns: 1,
            }),
        );

        expect(rankPopularDestinations(stays)).toHaveLength(
            POPULAR_DESTINATIONS_LIMIT,
        );
    });
});

describe("HomeService.getHome", () => {
    it("returns popular destinations from completed stays and empty sections", async () => {
        const { service, homeRepository } = createService({
            roomStays: buildRoomStays(["r1", 2], ["r2", 1], ["r3", 4]),
            rooms: [
                buildRoom("r1", "Santos"),
                buildRoom("r2", "Santos"),
                buildRoom("r3", "Paraty", "RJ"),
            ],
        });

        const home = await service.getHome();

        expect(homeRepository.findRoomCities).toHaveBeenCalledWith([
            "r1",
            "r2",
            "r3",
        ]);
        expect(home).toEqual({
            popularDestinations: [
                { city: "Paraty", state: "RJ", checkIns: 4 },
                { city: "Santos", state: "SP", checkIns: 3 },
            ],
            topRatedHotels: [],
            offers: [],
        });
    });

    it("skips rooms whose unit has no address", async () => {
        const { service } = createService({
            roomStays: buildRoomStays(["r1", 2], ["r2", 5]),
            rooms: [
                buildRoom("r1", "Santos"),
                { id: "r2", unit: { address: null } },
            ],
        });

        const { popularDestinations } = await service.getHome();

        expect(popularDestinations).toEqual([
            { city: "Santos", state: "SP", checkIns: 2 },
        ]);
    });

    it("does not look up rooms when there are no completed stays", async () => {
        const { service, homeRepository } = createService();

        const { popularDestinations } = await service.getHome();

        expect(popularDestinations).toEqual([]);
        expect(homeRepository.findRoomCities).not.toHaveBeenCalled();
    });
});

describe("HomeService.getHome offers", () => {
    it("lists the open offers of today in the business time zone", async () => {
        const { service, promotionRepository } = createService({
            offers: [buildOffer()],
        });

        const { offers } = await service.getHome();

        expect(promotionRepository.listPublicOffers).toHaveBeenCalledWith({
            today: new Date("2026-12-09T00:00:00.000Z"),
            take: OFFERS_LIMIT,
        });
        expect(offers).toEqual([
            {
                id: "promo-1",
                name: "Verão",
                discountType: "PERCENTAGE",
                discountValue: "15.00",
                minimumNights: 2,
                stayFrom: "2026-12-01",
                stayUntil: "2027-02-28",
                validUntil: "2027-01-31",
                hotel: {
                    id: "hotel-1",
                    name: "Hotel Atlântico",
                    category: "4 estrelas",
                    coverImage: null,
                },
            },
        ]);
    });

    it("shows the hotel cover and never its other image fields", async () => {
        const { service } = createService({
            offers: [
                buildOffer({
                    hotel: {
                        ...HOTEL,
                        images: [
                            {
                                url: "https://img/capa.jpg",
                                width: 800,
                                height: 600,
                            },
                        ],
                    },
                }),
            ],
        });

        const { offers } = await service.getHome();

        expect(offers[0].hotel.coverImage).toEqual({
            url: "https://img/capa.jpg",
            width: 800,
            height: 600,
        });
    });

    it("skips an offer without a public hotel", async () => {
        const { service } = createService({
            offers: [
                buildOffer({ hotel: null }),
                buildOffer({ id: "promo-2" }),
            ],
        });

        const { offers } = await service.getHome();

        expect(offers.map(({ id }) => id)).toEqual(["promo-2"]);
    });
});
