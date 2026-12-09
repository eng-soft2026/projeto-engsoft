import { getPrisma } from "../lib/prisma.js";

function buildRoomPricingFields(range) {
    return {
        id: true,
        unitId: true,
        roomTypeId: true,
        unit: { select: { hotelId: true } },
        roomType: { select: { defaultPrice: true } },
        priceHistory: {
            where: { validUntil: null },
            select: { price: true },
            take: 1,
        },
        pricePeriods: {
            where: {
                startDate: { lt: range.checkOut },
                endDate: { gte: range.checkIn },
            },
            select: { startDate: true, endDate: true, price: true },
            orderBy: { startDate: "asc" },
        },
    };
}

export function createPricingRepository(getClient = getPrisma) {
    return Object.freeze({
        findRoomsForPricing(roomIds, range, client = getClient()) {
            return client.room.findMany({
                where: { id: { in: roomIds } },
                select: buildRoomPricingFields(range),
                orderBy: { id: "asc" },
            });
        },
    });
}

export const pricingRepository = createPricingRepository();
