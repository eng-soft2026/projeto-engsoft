import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { ROOM_STATUSES } from "../constants/room-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { PUBLIC_UNIT_WHERE } from "./public-catalog-repository.js";

const AVAILABLE_ROOM_FIELDS = Object.freeze({
    id: true,
    number: true,
    floor: true,
    isAccessible: true,
    roomType: { select: { id: true, name: true, maxGuests: true } },
});

function buildScopeWhere({ unitId, hotelId, roomIds }) {
    if (roomIds !== undefined) {
        return { id: { in: roomIds } };
    }
    if (unitId !== undefined) {
        return { unitId };
    }
    return { unit: { hotelId } };
}

export function buildOccupyingReservationWhere(
    range,
    now,
    excludeReservationId,
) {
    const where = {
        reservation: buildOverlapWhere(range, "checkIn", "checkOut"),
        OR: [
            { status: RESERVATION_ROOM_STATUSES.CONFIRMED },
            {
                status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
                reservation: { holdExpiresAt: { gt: now } },
            },
        ],
    };
    if (excludeReservationId === undefined) {
        return where;
    }
    return { ...where, reservationId: { not: excludeReservationId } };
}

export function buildUnavailableRoomWhere(
    range,
    { now, excludeReservationId } = {},
) {
    const overlap = buildOverlapWhere(range);
    return {
        OR: [
            { isActive: false },
            { status: { not: ROOM_STATUSES.AVAILABLE } },
            { roomType: { isActive: false } },
            { blocks: { some: overlap } },
            { unit: { blocks: { some: overlap } } },
            {
                reservations: {
                    some: buildOccupyingReservationWhere(
                        range,
                        now,
                        excludeReservationId,
                    ),
                },
            },
        ],
    };
}

export function createAvailabilityRepository(getClient = getPrisma) {
    return Object.freeze({
        findPublicUnit(unitId, client = getClient()) {
            return client.hotelUnit.findFirst({
                where: { id: unitId, ...PUBLIC_UNIT_WHERE },
                select: { id: true },
            });
        },

        findPublicRooms(roomIds, client = getClient()) {
            return client.room.findMany({
                where: { id: { in: roomIds }, unit: PUBLIC_UNIT_WHERE },
                select: { id: true, unitId: true },
                orderBy: { id: "asc" },
            });
        },

        async findUnavailableRoomIds(
            scope,
            range,
            options,
            client = getClient(),
        ) {
            const rooms = await client.room.findMany({
                where: {
                    AND: [
                        buildScopeWhere(scope),
                        buildUnavailableRoomWhere(range, options),
                    ],
                },
                select: { id: true },
                orderBy: { id: "asc" },
            });
            return rooms.map((room) => room.id);
        },

        findAvailableRooms(
            { unitId, guests },
            range,
            options,
            client = getClient(),
        ) {
            return client.room.findMany({
                where: {
                    unitId,
                    roomType: { maxGuests: { gte: guests } },
                    NOT: buildUnavailableRoomWhere(range, options),
                },
                select: AVAILABLE_ROOM_FIELDS,
                orderBy: [{ number: "asc" }, { id: "asc" }],
            });
        },

        async lockRooms(roomIds, client) {
            const lockedIds = [];
            for (const roomId of roomIds) {
                const rows =
                    await client.$queryRaw`SELECT id FROM room WHERE id = ${roomId} FOR UPDATE`;
                if (rows.length > 0) {
                    lockedIds.push(roomId);
                }
            }
            return lockedIds;
        },
    });
}

export const availabilityRepository = createAvailabilityRepository();
