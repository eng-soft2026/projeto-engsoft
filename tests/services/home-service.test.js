import { describe, expect, it, vi } from "vitest";
import {
    POPULAR_DESTINATIONS_LIMIT,
    createHomeService,
    rankPopularDestinations,
} from "../../src/services/home-service.js";

function buildRoom(id, city, state = "SP") {
    return { id, unit: { address: { city, state } } };
}

function buildRoomStays(...entries) {
    return entries.map(([roomId, total]) => ({
        roomId,
        _count: { _all: total },
    }));
}

function createService({ roomStays = [], rooms = [] } = {}) {
    const homeRepository = {
        countCompletedStaysByRoom: vi.fn().mockResolvedValue(roomStays),
        findRoomCities: vi.fn().mockResolvedValue(rooms),
    };
    return {
        service: createHomeService({ homeRepository }),
        homeRepository,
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
