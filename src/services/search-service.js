import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import {
    buildBoundingBox,
    isWithinRadius,
} from "../modules/search/distance.js";
import { calculateRelevance } from "../modules/search/relevance-calculator.js";
import { searchCache as defaultSearchCache } from "../modules/search/search-cache.js";
import { searchRepository as defaultSearchRepository } from "../repositories/search-repository.js";
import { calendarDateToDate } from "../utils/calendar-date.js";
import { compareAmounts } from "../utils/money.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { pricingService as defaultPricingService } from "./pricing-service.js";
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

function presentSearchCard(unit, price) {
    return {
        unitId: unit.id,
        unitName: unit.name,
        hotel: unit.hotel,
        location: presentLocation(unit.address),
        coverImage: presentCoverImage(unit.images),
        availableRoomCount: unit.rooms.length,
        price,
        rating: { ...EMPTY_RATING },
    };
}

function buildOrigin({ lat, lng, radiusKm }) {
    if (radiusKm === undefined) {
        return null;
    }
    return { latitude: lat, longitude: lng, radiusKm };
}

function buildRepositoryFilters(query, origin) {
    return {
        q: query.q,
        city: query.city,
        state: query.state,
        neighborhood: query.neighborhood,
        amenityIds: query.amenityIds,
        acceptsPets: query.acceptsPets,
        accessible: query.accessible,
        bedTypes: query.bedTypes,
        minArea: query.minArea,
        maxArea: query.maxArea,
        bounds: origin ? buildBoundingBox(origin, origin.radiusKm) : undefined,
    };
}

function findLowestPrice(rooms, totalsByRoom) {
    return rooms.reduce((lowest, room) => {
        const total = totalsByRoom.get(room.id);
        if (total === undefined) {
            return lowest;
        }
        return lowest === null || compareAmounts(total, lowest) < 0
            ? total
            : lowest;
    }, null);
}

function isWithinPriceRange(price, { minPrice, maxPrice }) {
    if (!minPrice && !maxPrice) {
        return true;
    }
    if (price === null) {
        return false;
    }
    if (minPrice && compareAmounts(price, minPrice) < 0) {
        return false;
    }
    return !maxPrice || compareAmounts(price, maxPrice) <= 0;
}

function meetsMinRating(rating, minRating) {
    if (minRating === undefined) {
        return true;
    }
    return rating.average !== null && rating.average >= minRating;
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
    pricingService = defaultPricingService,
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

    async function loadRoomTotals(units, { checkIn, checkOut }) {
        const roomIds = units.flatMap((unit) =>
            unit.rooms.map((room) => room.id),
        );
        if (!checkIn || roomIds.length === 0) {
            return new Map();
        }
        const quote = await pricingService.quoteStay({
            roomIds,
            checkIn,
            checkOut,
        });
        return new Map(
            quote.rooms.map((room) => [room.roomId, room.totalPrice]),
        );
    }

    async function findMatchingUnits(query, stay) {
        const origin = buildOrigin(query);
        const units = await searchRepository.findCandidateUnits(
            buildRepositoryFilters(query, origin),
            stay,
        );
        const party = {
            roomCount: query.rooms,
            guests: query.adults + query.children,
        };
        return units.filter(
            (unit) =>
                canHostParty(unit.rooms, party) &&
                (!origin ||
                    isWithinRadius(origin, unit.address, origin.radiusKm)),
        );
    }

    async function findMatchingCards(query) {
        const stay = buildStay(query);
        const cached = await searchCache.read(query);
        if (cached.isHit) {
            return cached.cards;
        }
        const units = await findMatchingUnits(query, stay);
        const totalsByRoom = await loadRoomTotals(units, query);
        const priced = units
            .map((unit) => ({
                unit,
                card: presentSearchCard(
                    unit,
                    findLowestPrice(unit.rooms, totalsByRoom),
                ),
            }))
            .filter(
                ({ card }) =>
                    isWithinPriceRange(card.price, query) &&
                    meetsMinRating(card.rating, query.minRating),
            );
        const cardsByUnit = new Map(
            priced.map(({ unit, card }) => [unit.id, card]),
        );
        const ordered = await sortByRelevance(priced.map(({ unit }) => unit));
        const cards = ordered.map((unit) => cardsByUnit.get(unit.id));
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
