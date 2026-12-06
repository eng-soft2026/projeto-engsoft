import { ROOM_STATUSES } from "../constants/room-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { buildOverlapWhere } from "../modules/availability/date-range.js";
import { buildOccupyingReservationWhere } from "./availability-repository.js";

const BLOCK_PERIOD_FIELDS = Object.freeze({ startAt: true, endAt: true });

const SELLABLE_ROOM_WHERE = Object.freeze({
    isActive: true,
    status: ROOM_STATUSES.AVAILABLE,
    roomType: { isActive: true },
});

export function createOverbookingRepository(getClient = getPrisma) {
    return Object.freeze({
        async lockUnit(unitId, client) {
            const rows =
                await client.$queryRaw`SELECT id FROM hotel_unit WHERE id = ${unitId} FOR UPDATE`;
            return rows.length > 0;
        },

        findUnitCapacity(unitId, range, client = getClient()) {
            const overlap = buildOverlapWhere(range);
            return client.hotelUnit.findUnique({
                where: { id: unitId },
                select: {
                    id: true,
                    overbookingPercentage: true,
                    blocks: { where: overlap, select: BLOCK_PERIOD_FIELDS },
                    rooms: {
                        where: SELLABLE_ROOM_WHERE,
                        select: {
                            id: true,
                            blocks: {
                                where: overlap,
                                select: BLOCK_PERIOD_FIELDS,
                            },
                        },
                    },
                },
            });
        },

        async findOccupyingStays(
            unitId,
            range,
            { now, excludeReservationId },
            client = getClient(),
        ) {
            const items = await client.reservationRoom.findMany({
                where: {
                    ...buildOccupyingReservationWhere(
                        range,
                        now,
                        excludeReservationId,
                    ),
                    room: { unitId },
                },
                select: {
                    reservation: { select: { checkIn: true, checkOut: true } },
                },
            });
            return items.map((item) => item.reservation);
        },
    });
}

export const overbookingRepository = createOverbookingRepository();
