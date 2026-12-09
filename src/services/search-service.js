import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { DEFAULT_SEARCH_SORT, SEARCH_SORTS } from "../constants/search.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import {
    buildBoundingBox,
    calculateDistanceToKm,
    isWithinRadius,
} from "../modules/search/distance.js";
import {
    EMPTY_RATING,
    summarizeRatingsByKey,
} from "../modules/reviews/review-rating.js";
import { calculateUndiscountedTotal } from "../modules/pricing/price-calculation.js";
import { calculateRelevance } from "../modules/search/relevance-calculator.js";
import { searchCache as defaultSearchCache } from "../modules/search/search-cache.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";
import { searchRepository as defaultSearchRepository } from "../repositories/search-repository.js";
import { calendarDateToDate } from "../utils/calendar-date.js";
import { compareAmounts } from "../utils/money.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { pricingService as defaultPricingService } from "./pricing-service.js";
import { presentLocation } from "./public-catalog-service.js";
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

function presentSearchCard(unit, roomPrice, rating) {
    return {
        unitId: unit.id,
        unitName: unit.name,
        hotel: unit.hotel,
        location: presentLocation(unit.address),
        coverImage: presentCoverImage(unit.images),
        availableRoomCount: unit.rooms.length,
        price: roomPrice?.price ?? null,
        originalPrice: roomPrice?.originalPrice ?? null,
        rating,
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

function isDiscounted({ discountAmount }) {
    return Boolean(discountAmount) && compareAmounts(discountAmount, 0) > 0;
}

function toRoomPrice(quotedRoom) {
    return {
        price: quotedRoom.totalPrice,
        originalPrice: isDiscounted(quotedRoom)
            ? calculateUndiscountedTotal(quotedRoom.subtotalAmount)
            : null,
    };
}

function findLowestPrice(rooms, pricesByRoom) {
    return rooms.reduce((lowest, room) => {
        const roomPrice = pricesByRoom.get(room.id);
        if (roomPrice === undefined) {
            return lowest;
        }
        return lowest === null ||
            compareAmounts(roomPrice.price, lowest.price) < 0
            ? roomPrice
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

function compareNullsLast(first, second, compare) {
    if (first === null) {
        return second === null ? 0 : 1;
    }
    if (second === null) {
        return -1;
    }
    return compare(first, second);
}

function compareDescending(first, second) {
    return second - first;
}

function compareAscending(first, second) {
    return first - second;
}

function compareAmountsDescending(first, second) {
    return compareAmounts(second, first);
}

function rankEntries(entries, readKey, compare) {
    return entries
        .map((entry, position) => ({ entry, position, key: readKey(entry) }))
        .sort(
            (first, second) =>
                compareNullsLast(first.key, second.key, compare) ||
                first.position - second.position,
        )
        .map(({ entry }) => entry);
}

function countByUnit(rows) {
    return new Map(rows.map((row) => [row.unitId, row._count._all]));
}

function countByHotel(rows) {
    return new Map(rows.map((row) => [row.hotelId, row._count._all]));
}

function sumRoomCountsByUnit(rooms, key) {
    const totals = new Map();
    for (const room of rooms) {
        const current = totals.get(room.unitId) ?? 0;
        totals.set(room.unitId, current + room._count[key]);
    }
    return totals;
}

export function createSearchService({
    searchRepository = defaultSearchRepository,
    availabilityService = defaultAvailabilityService,
    searchCache = defaultSearchCache,
    searchHistoryService = defaultSearchHistoryService,
    pricingService = defaultPricingService,
    reviewRepository = defaultReviewRepository,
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

    async function loadRelevanceMetrics(units) {
        const unitIds = units.map((unit) => unit.id);
        const hotelIds = [...new Set(units.map((unit) => unit.hotel.id))];
        const [impressions, clicks, rooms, hotelFavorites, roomFavorites] =
            await Promise.all([
                searchRepository.countImpressionsByUnit(unitIds),
                searchRepository.countClicksByUnit(unitIds),
                searchRepository.countCompletedStaysByRoom(unitIds),
                searchRepository.countFavoritesByHotel(hotelIds),
                searchRepository.countFavoritesByRoom(unitIds),
            ]);
        return {
            impressions: countByUnit(impressions),
            clicks: countByUnit(clicks),
            completedStays: sumRoomCountsByUnit(rooms, "reservations"),
            hotelFavorites: countByHotel(hotelFavorites),
            roomFavorites: sumRoomCountsByUnit(roomFavorites, "favorites"),
        };
    }

    async function rankByRelevance(entries) {
        if (entries.length === 0) {
            return entries;
        }
        const metrics = await loadRelevanceMetrics(
            entries.map(({ unit }) => unit),
        );
        const maxCompletedStays = Math.max(
            0,
            ...metrics.completedStays.values(),
        );
        return rankEntries(
            entries,
            ({ unit, card }) =>
                calculateRelevance(
                    {
                        averageRating: card.rating.average,
                        completedStays:
                            metrics.completedStays.get(unit.id) ?? 0,
                        impressions: metrics.impressions.get(unit.id) ?? 0,
                        clicks: metrics.clicks.get(unit.id) ?? 0,
                        favorites:
                            (metrics.hotelFavorites.get(unit.hotel.id) ?? 0) +
                            (metrics.roomFavorites.get(unit.id) ?? 0),
                    },
                    { maxCompletedStays },
                ),
            compareDescending,
        );
    }

    async function sortEntries(entries, query) {
        const sort = query.sort ?? DEFAULT_SEARCH_SORT;
        if (sort === SEARCH_SORTS.PRICE_ASC) {
            return rankEntries(
                entries,
                ({ card }) => card.price,
                compareAmounts,
            );
        }
        if (sort === SEARCH_SORTS.PRICE_DESC) {
            return rankEntries(
                entries,
                ({ card }) => card.price,
                compareAmountsDescending,
            );
        }
        if (sort === SEARCH_SORTS.RATING) {
            return rankEntries(
                entries,
                ({ card }) => card.rating.average,
                compareDescending,
            );
        }
        if (sort === SEARCH_SORTS.DISTANCE) {
            const origin = { latitude: query.lat, longitude: query.lng };
            return rankEntries(
                entries,
                ({ unit }) => calculateDistanceToKm(origin, unit.address),
                compareAscending,
            );
        }
        return rankByRelevance(entries);
    }

    async function loadRoomPrices(units, { checkIn, checkOut }) {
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
            quote.rooms.map((room) => [room.roomId, toRoomPrice(room)]),
        );
    }

    async function loadRatings(units) {
        if (units.length === 0) {
            return new Map();
        }
        const reviews = await reviewRepository.listScoresByUnits(
            units.map((unit) => unit.id),
        );
        return summarizeRatingsByKey(
            reviews.map((review) => ({
                key: review.reservationRoom.room.unitId,
                score: review.overallScore,
            })),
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
        const [pricesByRoom, ratingsByUnit] = await Promise.all([
            loadRoomPrices(units, query),
            loadRatings(units),
        ]);
        const priced = units
            .map((unit) => ({
                unit,
                card: presentSearchCard(
                    unit,
                    findLowestPrice(unit.rooms, pricesByRoom),
                    ratingsByUnit.get(unit.id) ?? { ...EMPTY_RATING },
                ),
            }))
            .filter(
                ({ card }) =>
                    isWithinPriceRange(card.price, query) &&
                    meetsMinRating(card.rating, query.minRating),
            );
        const ordered = await sortEntries(priced, query);
        const cards = ordered.map(({ card }) => card);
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
