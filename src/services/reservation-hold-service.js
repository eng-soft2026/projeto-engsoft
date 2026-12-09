import { randomUUID } from "node:crypto";
import { RESERVATION_HOLD } from "../constants/reservation-hold.js";
import {
    ConflictError,
    ERROR_CODES,
    NotFoundError,
    ServiceUnavailableError,
    ValidationError,
} from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    appMetrics as defaultMetrics,
    HOLD_METRIC_EVENTS,
} from "../lib/metrics.js";
import { redisHoldStore } from "../modules/reservations/hold-store.js";
import { availabilityRepository as defaultAvailabilityRepository } from "../repositories/availability-repository.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { calendarDateToDate } from "../utils/calendar-date.js";

const MS_PER_SECOND = 1000;
const HOLD_STORE_UNAVAILABLE_MESSAGE = "Reservation hold store unavailable";

function createRoomNotAvailableError() {
    return new ConflictError(
        ERROR_CODES.ROOM_NOT_AVAILABLE,
        "One or more rooms are not available for the period.",
    );
}

function createHoldNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOLD_NOT_FOUND,
        "Reservation hold not found.",
    );
}

function toPublicHold(hold) {
    return {
        holdId: hold.id,
        unitId: hold.unitId,
        roomIds: hold.roomIds,
        checkIn: hold.checkIn,
        checkOut: hold.checkOut,
        expiresAt: hold.expiresAt,
    };
}

export function createReservationHoldService({
    holdStore = redisHoldStore,
    availabilityService = defaultAvailabilityService,
    availabilityRepository = defaultAvailabilityRepository,
    clock = () => new Date(),
    generateId = randomUUID,
    ttlSeconds = RESERVATION_HOLD.ttlSeconds,
    logger = defaultLogger,
    metrics = defaultMetrics,
} = {}) {
    async function useStore(operation) {
        try {
            return await operation(holdStore);
        } catch (error) {
            logger.error(HOLD_STORE_UNAVAILABLE_MESSAGE, {
                error: serializeError(error),
            });
            throw new ServiceUnavailableError(
                "Reservation holds are unavailable.",
            );
        }
    }

    async function loadUnitId(roomIds) {
        const rooms = await availabilityRepository.findPublicRooms(roomIds);
        if (rooms.length !== roomIds.length) {
            throw new NotFoundError(
                ERROR_CODES.ROOM_NOT_FOUND,
                "Room not found.",
            );
        }
        const unitIds = new Set(rooms.map((room) => room.unitId));
        if (unitIds.size > 1) {
            throw new ValidationError(
                "Os quartos devem pertencer à mesma unidade.",
            );
        }
        return rooms[0].unitId;
    }

    async function assertRoomsFree(roomIds, { checkIn, checkOut }, now) {
        const unavailableIds =
            await availabilityRepository.findUnavailableRoomIds(
                { roomIds },
                {
                    checkIn: calendarDateToDate(checkIn),
                    checkOut: calendarDateToDate(checkOut),
                },
                { now },
            );
        if (unavailableIds.length > 0) {
            throw createRoomNotAvailableError();
        }
    }

    async function createHold(user, { roomIds, checkIn, checkOut }) {
        availabilityService.assertBookableDates({ checkIn, checkOut });
        const uniqueIds = [...new Set(roomIds)].sort();
        const unitId = await loadUnitId(uniqueIds);
        const now = clock();
        await assertRoomsFree(uniqueIds, { checkIn, checkOut }, now);
        const hold = {
            id: generateId(),
            userId: user.id,
            unitId,
            roomIds: uniqueIds,
            checkIn,
            checkOut,
            expiresAt: new Date(
                now.getTime() + ttlSeconds * MS_PER_SECOND,
            ).toISOString(),
        };
        const isAcquired = await useStore((store) =>
            store.acquire(hold, ttlSeconds),
        );
        if (!isAcquired) {
            throw createRoomNotAvailableError();
        }
        metrics.recordHolds(HOLD_METRIC_EVENTS.CREATED);
        return toPublicHold(hold);
    }

    async function findOwnHold(user, holdId) {
        const hold = await useStore((store) => store.find(holdId));
        if (!hold || hold.userId !== user.id) {
            return null;
        }
        return hold;
    }

    async function getActiveHold(user, holdId) {
        const hold = await findOwnHold(user, holdId);
        if (!hold || new Date(hold.expiresAt) <= clock()) {
            throw new ConflictError(
                ERROR_CODES.HOLD_EXPIRED,
                "Reservation hold expired.",
            );
        }
        return toPublicHold(hold);
    }

    async function releaseHold(user, holdId) {
        const hold = await findOwnHold(user, holdId);
        if (!hold) {
            throw createHoldNotFoundError();
        }
        await useStore((store) => store.release(hold));
        return { holdId: hold.id };
    }

    return Object.freeze({ createHold, getActiveHold, releaseHold });
}

export const reservationHoldService = createReservationHoldService();
