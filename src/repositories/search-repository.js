import { ACCEPTANCE_TYPE_CODES } from "../constants/acceptance-types.js";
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

function buildAreaWhere({ minArea, maxArea }) {
    const area = {};
    if (minArea) {
        area.gte = minArea;
    }
    if (maxArea) {
        area.lte = maxArea;
    }
    return Object.keys(area).length > 0 ? { areaM2: area } : {};
}

function buildRoomWhere(filters, stay) {
    const where = {
        ...PUBLIC_ROOM_WHERE,
        roomType: {
            ...PUBLIC_ROOM_WHERE.roomType,
            ...buildAreaWhere(filters),
        },
    };
    if (filters.bedTypes) {
        where.roomType.beds = { some: { bedType: { in: filters.bedTypes } } };
    }
    if (filters.accessible) {
        where.isAccessible = true;
    }
    if (stay) {
        where.NOT = buildUnavailableRoomWhere(stay.range, { now: stay.now });
    }
    return where;
}

function buildAmenityWhere(amenityId, roomWhere) {
    return {
        OR: [
            { hotel: { amenities: { some: { amenityId } } } },
            { amenities: { some: { amenityId } } },
            {
                rooms: {
                    some: {
                        AND: [
                            roomWhere,
                            {
                                OR: [
                                    { amenities: { some: { amenityId } } },
                                    {
                                        roomType: {
                                            amenities: { some: { amenityId } },
                                        },
                                    },
                                ],
                            },
                        ],
                    },
                },
            },
        ],
    };
}

function buildBoundsWhere(bounds) {
    return {
        address: {
            latitude: { gte: bounds.minLatitude, lte: bounds.maxLatitude },
            longitude: { gte: bounds.minLongitude, lte: bounds.maxLongitude },
        },
    };
}

function buildUnitWhere(filters, roomWhere) {
    const conditions = buildTextWhere(filters);
    for (const amenityId of filters.amenityIds ?? []) {
        conditions.push(buildAmenityWhere(amenityId, roomWhere));
    }
    if (filters.acceptsPets) {
        conditions.push({
            hotel: {
                acceptances: {
                    some: {
                        isAllowed: true,
                        acceptanceType: { code: ACCEPTANCE_TYPE_CODES.PETS },
                    },
                },
            },
        });
    }
    if (filters.bounds) {
        conditions.push(buildBoundsWhere(filters.bounds));
    }
    return { ...PUBLIC_UNIT_WHERE, AND: conditions };
}

export function createSearchRepository(getClient = getPrisma) {
    return Object.freeze({
        findCandidateUnits(filters, stay, client = getClient()) {
            const roomWhere = buildRoomWhere(filters, stay);
            return client.hotelUnit.findMany({
                where: buildUnitWhere(filters, roomWhere),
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
                        where: roomWhere,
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

        countFavoritesByHotel(hotelIds, client = getClient()) {
            return client.favoriteHotelItem.groupBy({
                by: ["hotelId"],
                where: { hotelId: { in: hotelIds } },
                _count: { _all: true },
            });
        },

        countFavoritesByRoom(unitIds, client = getClient()) {
            return client.room.findMany({
                where: { unitId: { in: unitIds } },
                select: {
                    unitId: true,
                    _count: { select: { favorites: true } },
                },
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
