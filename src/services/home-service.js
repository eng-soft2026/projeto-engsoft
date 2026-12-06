import { homeRepository as defaultHomeRepository } from "../repositories/home-repository.js";

export const POPULAR_DESTINATIONS_LIMIT = 8;

function buildDestinationKey({ city, state }) {
    return `${state}|${city}`;
}

export function rankPopularDestinations(
    stays,
    limit = POPULAR_DESTINATIONS_LIMIT,
) {
    const destinations = new Map();
    for (const { city, state, checkIns } of stays) {
        const key = buildDestinationKey({ city, state });
        const current = destinations.get(key) ?? { city, state, checkIns: 0 };
        current.checkIns += checkIns;
        destinations.set(key, current);
    }
    return [...destinations.values()]
        .sort(
            (first, second) =>
                second.checkIns - first.checkIns ||
                first.city.localeCompare(second.city, "pt-BR") ||
                first.state.localeCompare(second.state, "pt-BR"),
        )
        .slice(0, limit);
}

export function createHomeService({
    homeRepository = defaultHomeRepository,
} = {}) {
    async function listPopularDestinations() {
        const roomStays = await homeRepository.countCompletedStaysByRoom();
        if (roomStays.length === 0) {
            return [];
        }
        const rooms = await homeRepository.findRoomCities(
            roomStays.map((row) => row.roomId),
        );
        const addressByRoom = new Map(
            rooms.map((room) => [room.id, room.unit.address]),
        );
        const stays = roomStays
            .map((row) => ({
                address: addressByRoom.get(row.roomId),
                checkIns: row._count._all,
            }))
            .filter(({ address }) => address)
            .map(({ address, checkIns }) => ({
                city: address.city,
                state: address.state,
                checkIns,
            }));
        return rankPopularDestinations(stays);
    }

    async function getHome() {
        return {
            popularDestinations: await listPopularDestinations(),
            topRatedHotels: [],
            offers: [],
        };
    }

    return Object.freeze({ getHome });
}

export const homeService = createHomeService();
