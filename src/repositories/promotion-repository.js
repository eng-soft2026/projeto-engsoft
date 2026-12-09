import { PROMOTION_TARGET_TYPES } from "../constants/promotion.js";
import { getPrisma } from "../lib/prisma.js";
import { buildManagedHotelWhere } from "./manager-dashboard-repository.js";
import {
    PUBLIC_ROOM_WHERE,
    PUBLIC_UNIT_WHERE,
    PUBLISHED_HOTEL_WHERE,
} from "./public-catalog-repository.js";

const NAMED_TARGET_FIELDS = Object.freeze({
    id: true,
    name: true,
    hotelId: true,
});

const ROOM_TARGET_FIELDS = Object.freeze({
    id: true,
    number: true,
    unit: { select: { hotelId: true } },
});

const PROMOTION_FIELDS = Object.freeze({
    id: true,
    name: true,
    discountType: true,
    discountValue: true,
    validFrom: true,
    validUntil: true,
    stayFrom: true,
    stayUntil: true,
    minimumNights: true,
    minimumSubtotalAmount: true,
    usageLimit: true,
    usageCount: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
    hotels: {
        select: { hotel: { select: { id: true, name: true } } },
        orderBy: { hotelId: "asc" },
    },
    units: {
        select: { unit: { select: NAMED_TARGET_FIELDS } },
        orderBy: { unitId: "asc" },
    },
    roomTypes: {
        select: { roomType: { select: NAMED_TARGET_FIELDS } },
        orderBy: { roomTypeId: "asc" },
    },
    rooms: {
        select: { room: { select: ROOM_TARGET_FIELDS } },
        orderBy: { roomId: "asc" },
    },
});

const APPLICABLE_PROMOTION_FIELDS = Object.freeze({
    id: true,
    name: true,
    discountType: true,
    discountValue: true,
    validFrom: true,
    validUntil: true,
    stayFrom: true,
    stayUntil: true,
    minimumNights: true,
    minimumSubtotalAmount: true,
    usageLimit: true,
    usageCount: true,
    isActive: true,
    hotels: { select: { hotelId: true } },
    units: { select: { unitId: true } },
    roomTypes: { select: { roomTypeId: true } },
    rooms: { select: { roomId: true } },
});

const OFFER_HOTEL_SELECT = Object.freeze({
    select: {
        id: true,
        name: true,
        category: true,
        images: {
            where: { isCover: true },
            select: { url: true, width: true, height: true },
            take: 1,
        },
    },
});

const OFFER_FIELDS = Object.freeze({
    id: true,
    name: true,
    discountType: true,
    discountValue: true,
    validUntil: true,
    stayFrom: true,
    stayUntil: true,
    minimumNights: true,
    hotels: { select: { hotel: OFFER_HOTEL_SELECT }, take: 1 },
    units: {
        select: { unit: { select: { hotel: OFFER_HOTEL_SELECT } } },
        take: 1,
    },
    roomTypes: {
        select: { roomType: { select: { hotel: OFFER_HOTEL_SELECT } } },
        take: 1,
    },
    rooms: {
        select: {
            room: {
                select: {
                    unit: { select: { hotel: OFFER_HOTEL_SELECT } },
                },
            },
        },
        take: 1,
    },
});

function buildOfferWhere(today, usageLimitField) {
    return {
        isActive: true,
        validFrom: { lte: today },
        validUntil: { gte: today },
        stayUntil: { gte: today },
        AND: [
            {
                OR: [
                    { usageLimit: null },
                    { usageCount: { lt: usageLimitField } },
                ],
            },
            {
                OR: [
                    { hotels: { some: { hotel: PUBLISHED_HOTEL_WHERE } } },
                    { units: { some: { unit: PUBLIC_UNIT_WHERE } } },
                    {
                        roomTypes: {
                            some: {
                                roomType: {
                                    isActive: true,
                                    hotel: PUBLISHED_HOTEL_WHERE,
                                },
                            },
                        },
                    },
                    {
                        rooms: {
                            some: {
                                room: {
                                    ...PUBLIC_ROOM_WHERE,
                                    unit: PUBLIC_UNIT_WHERE,
                                },
                            },
                        },
                    },
                ],
            },
        ],
    };
}

function findOfferHotel({ hotels, units, roomTypes, rooms }) {
    return (
        hotels[0]?.hotel ??
        units[0]?.unit.hotel ??
        roomTypes[0]?.roomType.hotel ??
        rooms[0]?.room.unit.hotel ??
        null
    );
}

function toOffer({ hotels, units, roomTypes, rooms, ...promotion }) {
    return {
        ...promotion,
        hotel: findOfferHotel({ hotels, units, roomTypes, rooms }),
    };
}

function toApplicablePromotion({
    hotels,
    units,
    roomTypes,
    rooms,
    ...promotion
}) {
    return {
        ...promotion,
        targets: {
            hotelIds: hotels.map(({ hotelId }) => hotelId),
            unitIds: units.map(({ unitId }) => unitId),
            roomTypeIds: roomTypes.map(({ roomTypeId }) => roomTypeId),
            roomIds: rooms.map(({ roomId }) => roomId),
        },
    };
}

function buildApplicableWhere({ targetIds, today, firstNight, lastNight }) {
    return {
        isActive: true,
        validFrom: { lte: today },
        validUntil: { gte: today },
        stayFrom: { lte: firstNight },
        stayUntil: { gte: lastNight },
        OR: [
            { hotels: { some: { hotelId: { in: targetIds.hotelIds } } } },
            { units: { some: { unitId: { in: targetIds.unitIds } } } },
            {
                roomTypes: {
                    some: { roomTypeId: { in: targetIds.roomTypeIds } },
                },
            },
            { rooms: { some: { roomId: { in: targetIds.roomIds } } } },
        ],
    };
}

function toHotelTarget({ id, name }) {
    return { type: PROMOTION_TARGET_TYPES.HOTEL, id, name, hotelId: id };
}

function toNamedTarget(type) {
    return ({ id, name, hotelId }) => ({ type, id, name, hotelId });
}

function toRoomTarget({ id, number, unit }) {
    return {
        type: PROMOTION_TARGET_TYPES.ROOM,
        id,
        name: number,
        hotelId: unit.hotelId,
    };
}

const toUnitTarget = toNamedTarget(PROMOTION_TARGET_TYPES.UNIT);
const toRoomTypeTarget = toNamedTarget(PROMOTION_TARGET_TYPES.ROOM_TYPE);

function toPromotion({ hotels, units, roomTypes, rooms, ...promotion }) {
    return {
        ...promotion,
        targets: [
            ...hotels.map(({ hotel }) => toHotelTarget(hotel)),
            ...units.map(({ unit }) => toUnitTarget(unit)),
            ...roomTypes.map(({ roomType }) => toRoomTypeTarget(roomType)),
            ...rooms.map(({ room }) => toRoomTarget(room)),
        ],
    };
}

function listTargetIds(targets, type) {
    return targets.filter((target) => target.type === type).map(({ id }) => id);
}

function buildTargetRows(targets) {
    const { HOTEL, UNIT, ROOM_TYPE, ROOM } = PROMOTION_TARGET_TYPES;
    return {
        hotels: listTargetIds(targets, HOTEL).map((hotelId) => ({ hotelId })),
        units: listTargetIds(targets, UNIT).map((unitId) => ({ unitId })),
        roomTypes: listTargetIds(targets, ROOM_TYPE).map((roomTypeId) => ({
            roomTypeId,
        })),
        rooms: listTargetIds(targets, ROOM).map((roomId) => ({ roomId })),
    };
}

function buildTargetsCreate(targets) {
    return Object.fromEntries(
        Object.entries(buildTargetRows(targets)).map(([relation, rows]) => [
            relation,
            { create: rows },
        ]),
    );
}

function buildTargetsReplace(targets) {
    return Object.fromEntries(
        Object.entries(buildTargetRows(targets)).map(([relation, rows]) => [
            relation,
            { deleteMany: {}, create: rows },
        ]),
    );
}

function buildManagedWhere(scope) {
    const hotel = buildManagedHotelWhere(scope);
    return {
        OR: [
            { hotels: { some: { hotel } } },
            { units: { some: { unit: { hotel } } } },
            { roomTypes: { some: { roomType: { hotel } } } },
            { rooms: { some: { room: { unit: { hotel } } } } },
        ],
    };
}

export function createPromotionRepository(getClient = getPrisma) {
    return Object.freeze({
        async create({ targets, ...data }, client = getClient()) {
            const promotion = await client.promotion.create({
                data: { ...data, ...buildTargetsCreate(targets) },
                select: PROMOTION_FIELDS,
            });
            return toPromotion(promotion);
        },

        async findById(id, client = getClient()) {
            const promotion = await client.promotion.findUnique({
                where: { id },
                select: PROMOTION_FIELDS,
            });
            return promotion && toPromotion(promotion);
        },

        async update(id, { targets, ...data }, client = getClient()) {
            const promotion = await client.promotion.update({
                where: { id },
                data: {
                    ...data,
                    ...(targets && buildTargetsReplace(targets)),
                },
                select: PROMOTION_FIELDS,
            });
            return toPromotion(promotion);
        },

        async listManaged(scope, { skip, take }, client = getClient()) {
            const promotions = await client.promotion.findMany({
                where: buildManagedWhere(scope),
                select: PROMOTION_FIELDS,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take,
            });
            return promotions.map(toPromotion);
        },

        countManaged(scope, client = getClient()) {
            return client.promotion.count({ where: buildManagedWhere(scope) });
        },

        async listApplicable(criteria, client = getClient()) {
            const promotions = await client.promotion.findMany({
                where: buildApplicableWhere(criteria),
                select: APPLICABLE_PROMOTION_FIELDS,
                orderBy: { id: "asc" },
            });
            return promotions.map(toApplicablePromotion);
        },

        async listPublicOffers({ today, take }, client = getClient()) {
            const promotions = await client.promotion.findMany({
                where: buildOfferWhere(
                    today,
                    client.promotion.fields.usageLimit,
                ),
                select: OFFER_FIELDS,
                orderBy: [{ validUntil: "asc" }, { id: "asc" }],
                take,
            });
            return promotions.map(toOffer);
        },

        async findTargets(targets, client = getClient()) {
            const { HOTEL, UNIT, ROOM_TYPE, ROOM } = PROMOTION_TARGET_TYPES;
            const buildWhere = (type) => ({
                id: { in: listTargetIds(targets, type) },
            });
            const hotels = await client.hotel.findMany({
                where: buildWhere(HOTEL),
                select: { id: true, name: true },
            });
            const units = await client.hotelUnit.findMany({
                where: buildWhere(UNIT),
                select: NAMED_TARGET_FIELDS,
            });
            const roomTypes = await client.roomType.findMany({
                where: buildWhere(ROOM_TYPE),
                select: NAMED_TARGET_FIELDS,
            });
            const rooms = await client.room.findMany({
                where: buildWhere(ROOM),
                select: ROOM_TARGET_FIELDS,
            });
            return [
                ...hotels.map(toHotelTarget),
                ...units.map(toUnitTarget),
                ...roomTypes.map(toRoomTypeTarget),
                ...rooms.map(toRoomTarget),
            ];
        },
    });
}

export const promotionRepository = createPromotionRepository();
