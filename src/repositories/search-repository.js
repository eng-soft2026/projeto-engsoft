import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { getPrisma } from "../lib/prisma.js";
import { buildUnavailableRoomWhere } from "./availability-repository.js";
import {
    PUBLIC_ROOM_WHERE,
    PUBLIC_UNIT_WHERE,
} from "./public-catalog-repository.js";

const SEARCH_ORDER = Object.freeze([
    { hotel: { name: "asc" } },
    { name: "asc" },
    { id: "asc" },
]);

function buildTextWhere({ q, city, state, neighborhood }) {
    const conditions = [];
    if (q) {
        conditions.push({
            OR: [
                { name: { contains: q } },
                { hotel: { name: { contains: q } } },
            ],
        });
    }
    if (city) {
        conditions.push({ address: { city: { contains: city } } });
    }
    if (state) {
        conditions.push({ address: { state } });
    }
    if (neighborhood) {
        conditions.push({
            address: { neighborhood: { contains: neighborhood } },
        });
    }
    return conditions;
}

function buildRoomWhere(stay) {
    if (!stay) {
        return PUBLIC_ROOM_WHERE;
    }
    return {
        ...PUBLIC_ROOM_WHERE,
        NOT: buildUnavailableRoomWhere(stay.range, { now: stay.now }),
    };
}

export function createSearchRepository(getClient = getPrisma) {
    return Object.freeze({
        findCandidateUnits(filters, stay, client = getClient()) {
            return client.hotelUnit.findMany({
                where: { ...PUBLIC_UNIT_WHERE, AND: buildTextWhere(filters) },
                select: {
                    id: true,
                    name: true,
                    hotel: { select: { id: true, name: true, category: true } },
                    address: {
                        select: {
                            neighborhood: true,
                            city: true,
                            state: true,
                            latitude: true,
                            longitude: true,
                        },
                    },
                    images: {
                        where: { isCover: true },
                        select: { url: true, width: true, height: true },
                        take: 1,
                    },
                    rooms: {
                        where: buildRoomWhere(stay),
                        select: {
                            id: true,
                            roomType: { select: { maxGuests: true } },
                        },
                        orderBy: { id: "asc" },
                    },
                },
                orderBy: SEARCH_ORDER,
            });
        },

        countImpressionsByUnit(unitIds, client = getClient()) {
            return client.searchImpression.groupBy({
                by: ["unitId"],
                where: { unitId: { in: unitIds } },
                _count: { _all: true },
            });
        },

        countClicksByUnit(unitIds, client = getClient()) {
            return client.searchClick.groupBy({
                by: ["unitId"],
                where: { unitId: { in: unitIds } },
                _count: { _all: true },
            });
        },

        countCompletedStaysByRoom(unitIds, client = getClient()) {
            return client.room.findMany({
                where: { unitId: { in: unitIds } },
                select: {
                    unitId: true,
                    _count: {
                        select: {
                            reservations: {
                                where: {
                                    status: RESERVATION_ROOM_STATUSES.COMPLETED,
                                },
                            },
                        },
                    },
                },
            });
        },
    });
}

export const searchRepository = createSearchRepository();
