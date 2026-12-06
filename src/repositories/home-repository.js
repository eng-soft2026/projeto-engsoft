import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { PUBLIC_UNIT_WHERE } from "./public-catalog-repository.js";

export function createHomeRepository(getClient = getPrisma) {
    return Object.freeze({
        countCompletedStaysByRoom(client = getClient()) {
            return client.reservationRoom.groupBy({
                by: ["roomId"],
                where: {
                    status: RESERVATION_ROOM_STATUSES.COMPLETED,
                    room: { unit: PUBLIC_UNIT_WHERE },
                },
                _count: { _all: true },
            });
        },

        findRoomCities(roomIds, client = getClient()) {
            return client.room.findMany({
                where: { id: { in: roomIds } },
                select: {
                    id: true,
                    unit: {
                        select: {
                            address: { select: { city: true, state: true } },
                        },
                    },
                },
            });
        },
    });
}

export const homeRepository = createHomeRepository();
