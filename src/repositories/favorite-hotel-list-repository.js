import { HOTEL_STATUSES } from "../constants/hotel-statuses.js";
import { getPrisma } from "../lib/prisma.js";

const CREATION_ORDER = Object.freeze([{ createdAt: "asc" }, { id: "asc" }]);

export const FAVORITE_HOTEL_ITEM_FIELDS = Object.freeze({
    id: true,
    listId: true,
    hotelId: true,
    createdAt: true,
    hotel: { select: { name: true, status: true } },
});

export const FAVORITE_HOTEL_LIST_FIELDS = Object.freeze({
    id: true,
    name: true,
    createdAt: true,
});

export function createFavoriteHotelListRepository(getClient = getPrisma) {
    return Object.freeze({
        listByUser(userId, client = getClient()) {
            return client.favoriteHotelList.findMany({
                where: { userId },
                orderBy: CREATION_ORDER,
                select: {
                    ...FAVORITE_HOTEL_LIST_FIELDS,
                    items: {
                        orderBy: CREATION_ORDER,
                        select: FAVORITE_HOTEL_ITEM_FIELDS,
                    },
                },
            });
        },

        create(data, client = getClient()) {
            return client.favoriteHotelList.create({
                data,
                select: FAVORITE_HOTEL_LIST_FIELDS,
            });
        },

        findByIdForUser(id, userId, client = getClient()) {
            return client.favoriteHotelList.findFirst({
                where: { id, userId },
                select: { id: true },
            });
        },

        findPublishedHotel(id, client = getClient()) {
            return client.hotel.findFirst({
                where: { id, status: HOTEL_STATUSES.PUBLISHED },
                select: { id: true },
            });
        },

        createItem(data, client = getClient()) {
            return client.favoriteHotelItem.create({
                data,
                select: FAVORITE_HOTEL_ITEM_FIELDS,
            });
        },

        findItemInList(id, listId, client = getClient()) {
            return client.favoriteHotelItem.findFirst({
                where: { id, listId },
                select: FAVORITE_HOTEL_ITEM_FIELDS,
            });
        },

        async deleteItemInList(id, listId, client = getClient()) {
            const { count } = await client.favoriteHotelItem.deleteMany({
                where: { id, listId },
            });
            return count > 0;
        },
    });
}

export const favoriteHotelListRepository = createFavoriteHotelListRepository();
