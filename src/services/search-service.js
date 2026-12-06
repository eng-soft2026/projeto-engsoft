import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { calculateRelevance } from "../modules/search/relevance-calculator.js";
import { searchRepository as defaultSearchRepository } from "../repositories/search-repository.js";
import { calendarDateToDate } from "../utils/calendar-date.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { EMPTY_RATING, presentLocation } from "./public-catalog-service.js";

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

    async function search(
        {
            q,
            city,
            state,
            neighborhood,
            checkIn,
            checkOut,
            adults,
            children,
            rooms,
        },
        { page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        const stay = buildStay({ checkIn, checkOut });
        const units = await searchRepository.findCandidateUnits(
            { q, city, state, neighborhood },
            stay,
        );
        const party = { roomCount: rooms, guests: adults + children };
        const matching = await sortByRelevance(
            units.filter((unit) => canHostParty(unit.rooms, party)),
        );
        const { skip, take } = getSkipTake({ page, pageSize });
        return {
            items: matching.slice(skip, skip + take).map(presentSearchCard),
            ...buildPageMeta({ page, pageSize, total: matching.length }),
        };
    }

    return Object.freeze({ search });
}

export const searchService = createSearchService();
