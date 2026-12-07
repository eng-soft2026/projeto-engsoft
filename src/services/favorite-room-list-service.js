import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { favoriteRoomListRepository as defaultFavoriteRoomListRepository } from "../repositories/favorite-room-list-repository.js";

function createListNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.FAVORITE_LIST_NOT_FOUND,
        "Lista de favoritos não encontrada.",
    );
}

function createListAlreadyExistsError() {
    return new ConflictError(
        ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS,
        "Você já tem uma lista de favoritos com este nome.",
    );
}

function createRoomNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.ROOM_NOT_FOUND,
        "Quarto não encontrado.",
    );
}

function createItemNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.FAVORITE_ITEM_NOT_FOUND,
        "Favorito não encontrado.",
    );
}

function createItemAlreadyExistsError() {
    return new ConflictError(
        ERROR_CODES.FAVORITE_ITEM_ALREADY_EXISTS,
        "Este quarto já está nesta lista.",
    );
}

export function presentFavoriteRoomItem(item) {
    const { room } = item;
    return {
        id: item.id,
        listId: item.listId,
        roomId: item.roomId,
        roomNumber: room.number,
        roomTypeName: room.roomType.name,
        isRoomActive: room.isActive,
        unitId: room.unit.id,
        unitName: room.unit.name,
        hotelId: room.unit.hotel.id,
        hotelName: room.unit.hotel.name,
        hotelStatus: room.unit.hotel.status,
        createdAt: item.createdAt,
    };
}

export function presentFavoriteRoomList(list) {
    return {
        id: list.id,
        name: list.name,
        createdAt: list.createdAt,
        items: (list.items ?? []).map(presentFavoriteRoomItem),
    };
}

export function createFavoriteRoomListService({ favoriteRoomListRepository }) {
    async function assertOwnList(user, listId) {
        const list = await favoriteRoomListRepository.findByIdForUser(
            listId,
            user.id,
        );
        if (!list) {
            throw createListNotFoundError();
        }
    }

    async function listLists(user) {
        const lists = await favoriteRoomListRepository.listByUser(user.id);
        return { lists: lists.map(presentFavoriteRoomList) };
    }

    async function createList(user, { name }) {
        try {
            const list = await favoriteRoomListRepository.create({
                userId: user.id,
                name,
            });
            return { list: presentFavoriteRoomList(list) };
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createListAlreadyExistsError();
            }
            throw error;
        }
    }

    async function addRoom(user, listId, { roomId }) {
        await assertOwnList(user, listId);
        const room = await favoriteRoomListRepository.findPublicRoom(roomId);
        if (!room) {
            throw createRoomNotFoundError();
        }
        try {
            const item = await favoriteRoomListRepository.createItem({
                listId,
                roomId,
            });
            return { item: presentFavoriteRoomItem(item) };
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createItemAlreadyExistsError();
            }
            throw error;
        }
    }

    async function removeItem(user, listId, itemId) {
        await assertOwnList(user, listId);
        const item = await favoriteRoomListRepository.findItemInList(
            itemId,
            listId,
        );
        if (!item) {
            throw createItemNotFoundError();
        }
        const isDeleted = await favoriteRoomListRepository.deleteItemInList(
            itemId,
            listId,
        );
        if (!isDeleted) {
            throw createItemNotFoundError();
        }
        return { item: presentFavoriteRoomItem(item) };
    }

    return Object.freeze({ listLists, createList, addRoom, removeItem });
}

export const favoriteRoomListService = createFavoriteRoomListService({
    favoriteRoomListRepository: defaultFavoriteRoomListRepository,
});
