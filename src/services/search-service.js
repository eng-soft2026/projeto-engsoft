import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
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
        const matching = units.filter((unit) =>
            canHostParty(unit.rooms, party),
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
