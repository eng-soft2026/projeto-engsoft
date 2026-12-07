import { getPrisma } from "../lib/prisma.js";
import {
    PUBLIC_ROOM_WHERE,
    PUBLIC_UNIT_WHERE,
} from "./public-catalog-repository.js";

const CREATION_ORDER = Object.freeze([{ createdAt: "asc" }, { id: "asc" }]);

export const FAVORITE_ROOM_ITEM_FIELDS = Object.freeze({
    id: true,
    listId: true,
    roomId: true,
    createdAt: true,
    room: {
        select: {
            number: true,
            isActive: true,
            roomType: { select: { name: true } },
            unit: {
                select: {
                    id: true,
                    name: true,
                    hotel: { select: { id: true, name: true, status: true } },
                },
            },
        },
    },
});

export const FAVORITE_ROOM_LIST_FIELDS = Object.freeze({
    id: true,
    name: true,
    createdAt: true,
});

export function createFavoriteRoomListRepository(getClient = getPrisma) {
    return Object.freeze({
        listByUser(userId, client = getClient()) {
            return client.favoriteRoomList.findMany({
                where: { userId },
                orderBy: CREATION_ORDER,
                select: {
                    ...FAVORITE_ROOM_LIST_FIELDS,
                    items: {
                        orderBy: CREATION_ORDER,
                        select: FAVORITE_ROOM_ITEM_FIELDS,
                    },
                },
            });
        },

        create(data, client = getClient()) {
            return client.favoriteRoomList.create({
                data,
                select: FAVORITE_ROOM_LIST_FIELDS,
            });
        },

        findByIdForUser(id, userId, client = getClient()) {
            return client.favoriteRoomList.findFirst({
                where: { id, userId },
                select: { id: true },
            });
        },

        findPublicRoom(id, client = getClient()) {
            return client.room.findFirst({
                where: { id, ...PUBLIC_ROOM_WHERE, unit: PUBLIC_UNIT_WHERE },
                select: { id: true },
            });
        },

        createItem(data, client = getClient()) {
            return client.favoriteRoomItem.create({
                data,
                select: FAVORITE_ROOM_ITEM_FIELDS,
            });
        },

        findItemInList(id, listId, client = getClient()) {
            return client.favoriteRoomItem.findFirst({
                where: { id, listId },
                select: FAVORITE_ROOM_ITEM_FIELDS,
            });
        },

        async deleteItemInList(id, listId, client = getClient()) {
            const { count } = await client.favoriteRoomItem.deleteMany({
                where: { id, listId },
            });
            return count > 0;
        },
    });
}

export const favoriteRoomListRepository = createFavoriteRoomListRepository();
