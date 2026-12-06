import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { buildOccupyingReservationWhere } from "./availability-repository.js";
import { MANAGER_ACCESS_FIELDS } from "./hotel-repository.js";

export const AVAILABILITY_BLOCK_FIELDS = Object.freeze({
    id: true,
    startAt: true,
    endAt: true,
    reason: true,
    createdByUserId: true,
    createdAt: true,
});

const HOTEL_ACCESS_FIELDS = Object.freeze({
    select: { ownerUserId: true, status: true, ...MANAGER_ACCESS_FIELDS },
});

const UNIT_BLOCK_FIELDS = Object.freeze({
    ...AVAILABILITY_BLOCK_FIELDS,
    unitId: true,
});

const ROOM_BLOCK_FIELDS = Object.freeze({
    ...AVAILABILITY_BLOCK_FIELDS,
    roomId: true,
});

const UNIT_BLOCK_WITH_ACCESS_FIELDS = Object.freeze({
    ...UNIT_BLOCK_FIELDS,
    unit: { select: { hotelId: true, hotel: HOTEL_ACCESS_FIELDS } },
});

const ROOM_BLOCK_WITH_ACCESS_FIELDS = Object.freeze({
    ...ROOM_BLOCK_FIELDS,
    room: {
        select: {
            unitId: true,
            unit: { select: { hotelId: true, hotel: HOTEL_ACCESS_FIELDS } },
        },
    },
});

const BLOCK_ORDER = Object.freeze([{ startAt: "asc" }, { id: "asc" }]);

const CALENDAR_ROOM_FIELDS = Object.freeze({
    id: true,
    number: true,
    floor: true,
    status: true,
    roomType: { select: { name: true, isActive: true } },
});

const CALENDAR_RESERVATION_ROOM_FIELDS = Object.freeze({
    id: true,
    roomId: true,
    reservation: {
        select: { code: true, checkIn: true, checkOut: true },
    },
});

function buildReservationScopeWhere({ unitId, roomId }) {
    if (roomId !== undefined) {
        return { roomId };
    }
    return { room: { unitId } };
}

function createBlockModelAccess(
    { model, ownerField, fields, accessFields },
    getClient,
) {
    return Object.freeze({
        create(data, client = getClient()) {
            return client[model].create({ data, select: fields });
        },

        list(ownerId, { skip, take } = {}, client = getClient()) {
            return client[model].findMany({
                where: { [ownerField]: ownerId },
                select: fields,
                orderBy: BLOCK_ORDER,
                ...(skip !== undefined && { skip }),
                ...(take !== undefined && { take }),
            });
        },

        count(ownerId, client = getClient()) {
            return client[model].count({ where: { [ownerField]: ownerId } });
        },

        findByIdWithAccess(id, client = getClient()) {
            return client[model].findUnique({
                where: { id },
                select: accessFields,
            });
        },

        listOverlapping(ownerIds, range, client = getClient()) {
            return client[model].findMany({
                where: {
                    [ownerField]: { in: ownerIds },
                    ...buildOverlapWhere(range),
                },
                select: fields,
                orderBy: BLOCK_ORDER,
            });
        },

        findOverlapping(ownerId, range, client = getClient()) {
            return client[model].findFirst({
                where: { [ownerField]: ownerId, ...buildOverlapWhere(range) },
                select: { id: true },
            });
        },

        updateEnd(id, endAt, client = getClient()) {
            return client[model].update({
                where: { id },
                data: { endAt },
                select: fields,
            });
        },

        async deleteById(id, client = getClient()) {
            await client[model].delete({ where: { id }, select: { id: true } });
        },
    });
}

const UNIT_BLOCK_MODEL = Object.freeze({
    model: "unitBlock",
    ownerField: "unitId",
    fields: UNIT_BLOCK_FIELDS,
    accessFields: UNIT_BLOCK_WITH_ACCESS_FIELDS,
});

const ROOM_BLOCK_MODEL = Object.freeze({
    model: "roomBlock",
    ownerField: "roomId",
    fields: ROOM_BLOCK_FIELDS,
    accessFields: ROOM_BLOCK_WITH_ACCESS_FIELDS,
});

export function createAvailabilityBlockRepository(getClient = getPrisma) {
    return Object.freeze({
        unitBlocks: createBlockModelAccess(UNIT_BLOCK_MODEL, getClient),
        roomBlocks: createBlockModelAccess(ROOM_BLOCK_MODEL, getClient),

        async listRoomIdsByUnit(unitId, client = getClient()) {
            const rooms = await client.room.findMany({
                where: { unitId },
                select: { id: true },
                orderBy: { id: "asc" },
            });
            return rooms.map((room) => room.id);
        },

        listCalendarRooms(unitId, client = getClient()) {
            return client.room.findMany({
                where: { unitId, isActive: true },
                select: CALENDAR_ROOM_FIELDS,
                orderBy: [{ number: "asc" }, { id: "asc" }],
            });
        },

        listOccupyingReservationRooms(
            unitId,
            range,
            now,
            client = getClient(),
        ) {
            return client.reservationRoom.findMany({
                where: {
                    room: { unitId },
                    ...buildOccupyingReservationWhere(range, now),
                },
                select: CALENDAR_RESERVATION_ROOM_FIELDS,
                orderBy: [{ reservation: { checkIn: "asc" } }, { id: "asc" }],
            });
        },

        countOccupyingReservations(scope, range, now, client = getClient()) {
            return client.reservationRoom.count({
                where: {
                    ...buildReservationScopeWhere(scope),
                    ...buildOccupyingReservationWhere(range, now),
                },
            });
        },
    });
}

export const availabilityBlockRepository = createAvailabilityBlockRepository();
