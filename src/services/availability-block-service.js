import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import {
    ConflictError,
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    canManageHotel,
    canViewHotel,
} from "../modules/hotels/hotel-access.js";
import {
    canOperateHotel,
    createInvalidHotelStatusError,
} from "../modules/hotels/hotel-status-machine.js";
import { availabilityCache as defaultAvailabilityCache } from "../modules/availability/availability-cache.js";
import { availabilityBlockRepository as defaultAvailabilityBlockRepository } from "../repositories/availability-block-repository.js";
import { availabilityRepository as defaultAvailabilityRepository } from "../repositories/availability-repository.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { roomRepository as defaultRoomRepository } from "../repositories/room-repository.js";
import { unitRepository as defaultUnitRepository } from "../repositories/unit-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";

export const BLOCK_DELETE_OUTCOMES = Object.freeze({
    DELETED: "DELETED",
    ENDED: "ENDED",
});

export const BLOCK_WARNING_CODES = Object.freeze({
    FUTURE_RESERVATIONS: "FUTURE_RESERVATIONS",
});

const FAR_FUTURE = calendarDateToDate("9999-12-31");

function createBlockNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.BLOCK_NOT_FOUND,
        "Bloqueio não encontrado.",
    );
}

function createBlockOverlapError() {
    return new ConflictError(
        ERROR_CODES.BLOCK_OVERLAP,
        "Já existe um bloqueio nessas datas.",
    );
}

function createBlockConflictsWithReservationError() {
    return new ConflictError(
        ERROR_CODES.BLOCK_CONFLICTS_WITH_RESERVATION,
        "Há reservas no período. Cancele-as antes de bloquear.",
    );
}

function createBlockPastError() {
    return new ConflictError(
        ERROR_CODES.BLOCK_PAST,
        "Bloqueios já encerrados não podem ser excluídos.",
    );
}

function createRoomInactiveError() {
    return new ConflictError(
        ERROR_CODES.ROOM_INACTIVE,
        "O quarto está desativado.",
    );
}

export function presentAvailabilityBlock(block) {
    return {
        id: block.id,
        ...(block.unitId !== undefined && { unitId: block.unitId }),
        ...(block.roomId !== undefined && { roomId: block.roomId }),
        startDate: dateToCalendarDate(block.startAt),
        endDate: dateToCalendarDate(block.endAt),
        reason: block.reason,
        createdByUserId: block.createdByUserId,
        createdAt: block.createdAt,
    };
}

function presentCalendarRoom(room) {
    return {
        id: room.id,
        number: room.number,
        floor: room.floor,
        status: room.status,
        roomTypeName: room.roomType.name,
        isRoomTypeActive: room.roomType.isActive,
    };
}

function presentCalendarReservation(reservationRoom) {
    return {
        id: reservationRoom.id,
        roomId: reservationRoom.roomId,
        reservationCode: reservationRoom.reservation.code,
        checkIn: dateToCalendarDate(reservationRoom.reservation.checkIn),
        checkOut: dateToCalendarDate(reservationRoom.reservation.checkOut),
    };
}

function buildWarnings(futureReservationCount) {
    if (futureReservationCount === 0) {
        return [];
    }
    return [
        {
            code: BLOCK_WARNING_CODES.FUTURE_RESERVATIONS,
            count: futureReservationCount,
            message: `Há ${futureReservationCount} reserva(s) futura(s) fora do período bloqueado.`,
        },
    ];
}

export function createAvailabilityBlockService({
    availabilityBlockRepository,
    availabilityRepository,
    unitRepository,
    roomRepository,
    hotelRepository,
    transactionRunner,
    availabilityCache,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
}) {
    const targets = Object.freeze({
        unit: {
            blocks: availabilityBlockRepository.unitBlocks,
            ownerField: "unitId",
            async load(unitId, client) {
                const unit = await unitRepository.findByIdWithHotel(
                    unitId,
                    client,
                );
                return (
                    unit && {
                        unitId,
                        hotelId: unit.hotelId,
                        hotel: unit.hotel,
                        isActive: true,
                    }
                );
            },
            listRoomIds: (unitId, client) =>
                availabilityBlockRepository.listRoomIdsByUnit(unitId, client),
            createNotFoundError: () =>
                new NotFoundError(
                    ERROR_CODES.UNIT_NOT_FOUND,
                    "Unidade não encontrada.",
                ),
        },
        room: {
            blocks: availabilityBlockRepository.roomBlocks,
            ownerField: "roomId",
            async load(roomId, client) {
                const room = await roomRepository.findByIdWithAccess(
                    roomId,
                    client,
                );
                return (
                    room && {
                        unitId: room.unitId,
                        hotelId: room.unit.hotelId,
                        hotel: room.unit.hotel,
                        isActive: room.isActive,
                    }
                );
            },
            listRoomIds: async (roomId) => [roomId],
            createNotFoundError: () =>
                new NotFoundError(
                    ERROR_CODES.ROOM_NOT_FOUND,
                    "Quarto não encontrado.",
                ),
        },
    });

    function getToday() {
        return getCalendarDateInTimeZone(clock(), timeZone);
    }

    function assertHotelOperable(hotel) {
        if (!canOperateHotel(hotel.status)) {
            throw createInvalidHotelStatusError();
        }
    }

    async function loadManagedOwner(target, manager, ownerId, client) {
        const owner = await target.load(ownerId, client);
        if (!owner || !canManageHotel(manager, owner.hotel)) {
            throw target.createNotFoundError();
        }
        assertHotelOperable(owner.hotel);
        if (!owner.isActive) {
            throw createRoomInactiveError();
        }
        return owner;
    }

    async function assertNoConflicts(target, ownerId, range, client) {
        const overlapping = await target.blocks.findOverlapping(
            ownerId,
            range,
            client,
        );
        if (overlapping) {
            throw createBlockOverlapError();
        }
        const reservations =
            await availabilityBlockRepository.countOccupyingReservations(
                { [target.ownerField]: ownerId },
                range,
                clock(),
                client,
            );
        if (reservations > 0) {
            throw createBlockConflictsWithReservationError();
        }
    }

    function countFutureReservations(target, ownerId, client) {
        return availabilityBlockRepository.countOccupyingReservations(
            { [target.ownerField]: ownerId },
            { checkIn: calendarDateToDate(getToday()), checkOut: FAR_FUTURE },
            clock(),
            client,
        );
    }

    async function createBlock(target, manager, ownerId, input) {
        const owner = await loadManagedOwner(target, manager, ownerId);
        if (input.startDate < getToday()) {
            throw new ValidationError(
                "A data inicial não pode ser anterior a hoje.",
            );
        }
        const range = {
            checkIn: calendarDateToDate(input.startDate),
            checkOut: calendarDateToDate(input.endDate),
        };

        const created = await transactionRunner.run(async (client) => {
            await hotelRepository.lockForUpdate(owner.hotelId, client);
            await loadManagedOwner(target, manager, ownerId, client);
            const roomIds = await target.listRoomIds(ownerId, client);
            await availabilityRepository.lockRooms(roomIds, client);
            await assertNoConflicts(target, ownerId, range, client);
            const futureReservations = await countFutureReservations(
                target,
                ownerId,
                client,
            );
            const block = await target.blocks.create(
                {
                    [target.ownerField]: ownerId,
                    startAt: range.checkIn,
                    endAt: range.checkOut,
                    reason: input.reason,
                    createdByUserId: manager.id,
                },
                client,
            );
            return {
                ...presentAvailabilityBlock(block),
                warnings: buildWarnings(futureReservations),
            };
        });
        await availabilityCache.invalidateUnits([owner.unitId]);
        return created;
    }

    async function listBlocks(
        target,
        user,
        ownerId,
        { page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        const owner = await target.load(ownerId);
        if (!owner || !canViewHotel(user, owner.hotel)) {
            throw target.createNotFoundError();
        }
        const skipTake = getSkipTake({ page, pageSize });
        const [blocks, total] = await Promise.all([
            target.blocks.list(ownerId, skipTake),
            target.blocks.count(ownerId),
        ]);
        return {
            items: blocks.map(presentAvailabilityBlock),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    async function getUnitCalendar(manager, unitId, { from, to }) {
        const unit = await targets.unit.load(unitId);
        if (!unit || !canManageHotel(manager, unit.hotel)) {
            throw targets.unit.createNotFoundError();
        }
        const range = {
            checkIn: calendarDateToDate(from),
            checkOut: calendarDateToDate(to),
        };
        const rooms =
            await availabilityBlockRepository.listCalendarRooms(unitId);
        const roomIds = rooms.map((room) => room.id);
        const [unitBlocks, roomBlocks, reservations] = await Promise.all([
            availabilityBlockRepository.unitBlocks.listOverlapping(
                [unitId],
                range,
            ),
            availabilityBlockRepository.roomBlocks.listOverlapping(
                roomIds,
                range,
            ),
            availabilityBlockRepository.listOccupyingReservationRooms(
                unitId,
                range,
                clock(),
            ),
        ]);
        return {
            unitId,
            from,
            to,
            today: getToday(),
            rooms: rooms.map(presentCalendarRoom),
            unitBlocks: unitBlocks.map(presentAvailabilityBlock),
            roomBlocks: roomBlocks.map(presentAvailabilityBlock),
            reservations: reservations.map(presentCalendarReservation),
        };
    }

    async function findBlock(blockId, client) {
        const unitBlock = await targets.unit.blocks.findByIdWithAccess(
            blockId,
            client,
        );
        if (unitBlock) {
            return {
                target: targets.unit,
                block: unitBlock,
                unitId: unitBlock.unitId,
                hotelId: unitBlock.unit.hotelId,
                hotel: unitBlock.unit.hotel,
            };
        }
        const roomBlock = await targets.room.blocks.findByIdWithAccess(
            blockId,
            client,
        );
        if (roomBlock) {
            return {
                target: targets.room,
                block: roomBlock,
                unitId: roomBlock.room.unitId,
                hotelId: roomBlock.room.unit.hotelId,
                hotel: roomBlock.room.unit.hotel,
            };
        }
        return null;
    }

    async function loadDeletableBlock(manager, blockId, client) {
        const found = await findBlock(blockId, client);
        if (!found || !canManageHotel(manager, found.hotel)) {
            throw createBlockNotFoundError();
        }
        assertHotelOperable(found.hotel);
        return found;
    }

    async function deleteBlock(manager, blockId) {
        const { hotelId, unitId } = await loadDeletableBlock(manager, blockId);

        const result = await transactionRunner.run(async (client) => {
            await hotelRepository.lockForUpdate(hotelId, client);
            const { target, block } = await loadDeletableBlock(
                manager,
                blockId,
                client,
            );
            const today = getToday();
            if (dateToCalendarDate(block.startAt) >= today) {
                await target.blocks.deleteById(blockId, client);
                return { id: blockId, outcome: BLOCK_DELETE_OUTCOMES.DELETED };
            }
            if (dateToCalendarDate(block.endAt) <= today) {
                throw createBlockPastError();
            }
            const ended = await target.blocks.updateEnd(
                blockId,
                calendarDateToDate(today),
                client,
            );
            return {
                id: blockId,
                outcome: BLOCK_DELETE_OUTCOMES.ENDED,
                block: presentAvailabilityBlock(ended),
            };
        });
        await availabilityCache.invalidateUnits([unitId]);
        return result;
    }

    return Object.freeze({
        createUnitBlock: (manager, unitId, input) =>
            createBlock(targets.unit, manager, unitId, input),
        createRoomBlock: (manager, roomId, input) =>
            createBlock(targets.room, manager, roomId, input),
        listUnitBlocks: (user, unitId, pagination) =>
            listBlocks(targets.unit, user, unitId, pagination),
        listRoomBlocks: (user, roomId, pagination) =>
            listBlocks(targets.room, user, roomId, pagination),
        deleteBlock,
        getUnitCalendar,
    });
}

export const availabilityBlockService = createAvailabilityBlockService({
    availabilityBlockRepository: defaultAvailabilityBlockRepository,
    availabilityRepository: defaultAvailabilityRepository,
    unitRepository: defaultUnitRepository,
    roomRepository: defaultRoomRepository,
    hotelRepository: defaultHotelRepository,
    transactionRunner: defaultTransactionRunner,
    availabilityCache: defaultAvailabilityCache,
});
