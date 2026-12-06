import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { calculateRelevance } from "../modules/search/relevance-calculator.js";
import { searchCache as defaultSearchCache } from "../modules/search/search-cache.js";
import { searchRepository as defaultSearchRepository } from "../repositories/search-repository.js";
import { calendarDateToDate } from "../utils/calendar-date.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { EMPTY_RATING, presentLocation } from "./public-catalog-service.js";
import { searchHistoryService as defaultSearchHistoryService } from "./search-history-service.js";

export function canHostParty(rooms, { roomCount, guests }) {
    if (rooms.length < roomCount) {
        return false;
    }
    const capacity = rooms
        .map((room) => room.roomType.maxGuests)
        .sort((first, second) => second - first)
        .slice(0, roomCount)
        .reduce((total, maxGuests) => total + maxGuests, 0);
    return capacity >= guests;
}

function presentCoverImage(images) {
    const [cover] = images;
    return cover
        ? { url: cover.url, width: cover.width, height: cover.height }
        : null;
}

function presentSearchCard(unit) {
    return {
        unitId: unit.id,
        unitName: unit.name,
        hotel: unit.hotel,
        location: presentLocation(unit.address),
        coverImage: presentCoverImage(unit.images),
        availableRoomCount: unit.rooms.length,
        rating: { ...EMPTY_RATING },
    };
}

function countByUnit(rows) {
    return new Map(rows.map((row) => [row.unitId, row._count._all]));
}

function sumStaysByUnit(rooms) {
    const stays = new Map();
    for (const room of rooms) {
        const current = stays.get(room.unitId) ?? 0;
        stays.set(room.unitId, current + room._count.reservations);
    }
    return stays;
}

export function createSearchService({
    searchRepository = defaultSearchRepository,
    availabilityService = defaultAvailabilityService,
    searchCache = defaultSearchCache,
    searchHistoryService = defaultSearchHistoryService,
    clock = () => new Date(),
} = {}) {
    function buildStay({ checkIn, checkOut }) {
        if (!checkIn) {
            return null;
        }
        availabilityService.assertBookableDates({ checkIn, checkOut });
        return {
            range: {
                checkIn: calendarDateToDate(checkIn),
                checkOut: calendarDateToDate(checkOut),
            },
            now: clock(),
        };
    }

    async function loadRelevanceMetrics(unitIds) {
        const [impressions, clicks, rooms] = await Promise.all([
            searchRepository.countImpressionsByUnit(unitIds),
            searchRepository.countClicksByUnit(unitIds),
            searchRepository.countCompletedStaysByRoom(unitIds),
        ]);
        return {
            impressions: countByUnit(impressions),
            clicks: countByUnit(clicks),
            completedStays: sumStaysByUnit(rooms),
        };
    }

    async function sortByRelevance(units) {
        if (units.length === 0) {
            return units;
        }
        const metrics = await loadRelevanceMetrics(
            units.map((unit) => unit.id),
        );
        const maxCompletedStays = Math.max(
            0,
            ...metrics.completedStays.values(),
        );
        return units
            .map((unit, position) => ({
                unit,
                position,
                score: calculateRelevance(
                    {
                        averageRating: EMPTY_RATING.average,
                        completedStays:
                            metrics.completedStays.get(unit.id) ?? 0,
                        impressions: metrics.impressions.get(unit.id) ?? 0,
                        clicks: metrics.clicks.get(unit.id) ?? 0,
                        favorites: 0,
                    },
                    { maxCompletedStays },
                ),
            }))
            .sort(
                (first, second) =>
                    second.score - first.score ||
                    first.position - second.position,
            )
            .map(({ unit }) => unit);
    }

    async function findMatchingCards(query) {
        const stay = buildStay(query);
        const cached = await searchCache.read(query);
        if (cached.isHit) {
            return cached.cards;
        }
        const { q, city, state, neighborhood, adults, children, rooms } = query;
        const units = await searchRepository.findCandidateUnits(
            { q, city, state, neighborhood },
            stay,
        );
        const party = { roomCount: rooms, guests: adults + children };
        const matching = await sortByRelevance(
            units.filter((unit) => canHostParty(unit.rooms, party)),
        );
        const cards = matching.map(presentSearchCard);
        await searchCache.write(query, cards);
        return cards;
    }

    async function search(
        query,
        { page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
        { user = null } = {},
    ) {
        const cards = await findMatchingCards(query);
        const searchId =
            page === 1
                ? await searchHistoryService.recordSearch(user, query)
                : null;
        const { skip, take } = getSkipTake({ page, pageSize });
        return {
            items: cards.slice(skip, skip + take),
            ...buildPageMeta({ page, pageSize, total: cards.length }),
            searchId,
        };
    }

    return Object.freeze({ search });
}

export const searchService = createSearchService();
