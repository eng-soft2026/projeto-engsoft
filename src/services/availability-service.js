import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import {
    ConflictError,
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../lib/errors.js";
import { availabilityCache as defaultAvailabilityCache } from "../modules/availability/availability-cache.js";
import { availabilityRepository as defaultAvailabilityRepository } from "../repositories/availability-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";

const MAX_ADVANCE_IN_YEARS = 1;

function addYearsToCalendarDate(value, years) {
    const date = calendarDateToDate(value);
    date.setUTCFullYear(date.getUTCFullYear() + years);
    return dateToCalendarDate(date);
}

function createInvalidPeriodError(message) {
    return new ValidationError(message, ERROR_CODES.INVALID_BOOKING_PERIOD);
}

function toPublicRoom(room) {
    return {
        id: room.id,
        number: room.number,
        floor: room.floor,
        isAccessible: room.isAccessible,
        roomType: {
            id: room.roomType.id,
            name: room.roomType.name,
            maxGuests: room.roomType.maxGuests,
        },
    };
}

export function createAvailabilityService({
    availabilityRepository = defaultAvailabilityRepository,
    availabilityCache = defaultAvailabilityCache,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
} = {}) {
    function assertBookableDates({ checkIn, checkOut }) {
        const today = getCalendarDateInTimeZone(clock(), timeZone);
        if (checkOut <= checkIn) {
            throw createInvalidPeriodError("Check-out must be after check-in.");
        }
        if (checkIn < today) {
            throw createInvalidPeriodError("Check-in must not be in the past.");
        }
        if (checkIn > addYearsToCalendarDate(today, MAX_ADVANCE_IN_YEARS)) {
            throw createInvalidPeriodError(
                "Check-in must be at most 1 year from now.",
            );
        }
    }

    async function listAvailableRooms({ unitId, checkIn, checkOut, guests }) {
        assertBookableDates({ checkIn, checkOut });
        const unit = await availabilityRepository.findPublicUnit(unitId);
        if (!unit) {
            throw new NotFoundError(
                ERROR_CODES.UNIT_NOT_FOUND,
                "Unit not found.",
            );
        }
        const cacheParams = { unitId, checkIn, checkOut, guests };
        const cached = await availabilityCache.read(cacheParams);
        if (cached.isHit) {
            return { ...cacheParams, rooms: cached.rooms };
        }
        const range = {
            checkIn: calendarDateToDate(checkIn),
            checkOut: calendarDateToDate(checkOut),
        };
        const storedRooms = await availabilityRepository.findAvailableRooms(
            { unitId, guests },
            range,
            { now: clock() },
        );
        const rooms = storedRooms.map(toPublicRoom);
        await availabilityCache.write(cacheParams, rooms);
        return { ...cacheParams, rooms };
    }

    async function assertRoomsAvailable(
        roomIds,
        range,
        client,
        { excludeReservationId } = {},
    ) {
        const uniqueIds = [...new Set(roomIds)].sort();
        if (uniqueIds.length === 0) {
            return;
        }
        const lockedIds = await availabilityRepository.lockRooms(
            uniqueIds,
            client,
        );
        const unavailableIds =
            await availabilityRepository.findUnavailableRoomIds(
                { roomIds: uniqueIds },
                range,
                { now: clock(), excludeReservationId },
                client,
            );
        if (
            lockedIds.length !== uniqueIds.length ||
            unavailableIds.length > 0
        ) {
            throw new ConflictError(
                ERROR_CODES.ROOM_NOT_AVAILABLE,
                "One or more rooms are not available for the period.",
            );
        }
    }

    return Object.freeze({
        assertBookableDates,
        listAvailableRooms,
        assertRoomsAvailable,
    });
}

export const availabilityService = createAvailabilityService();
