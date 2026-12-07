import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { favoriteHotelListRepository as defaultFavoriteHotelListRepository } from "../repositories/favorite-hotel-list-repository.js";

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

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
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
        "Este hotel já está nesta lista.",
    );
}

export function presentFavoriteHotelItem(item) {
    return {
        id: item.id,
        listId: item.listId,
        hotelId: item.hotelId,
        hotelName: item.hotel.name,
        hotelStatus: item.hotel.status,
        createdAt: item.createdAt,
    };
}

export function presentFavoriteHotelList(list) {
    return {
        id: list.id,
        name: list.name,
        createdAt: list.createdAt,
        items: (list.items ?? []).map(presentFavoriteHotelItem),
    };
}

export function createFavoriteHotelListService({
    favoriteHotelListRepository,
}) {
    async function assertOwnList(user, listId) {
        const list = await favoriteHotelListRepository.findByIdForUser(
            listId,
            user.id,
        );
        if (!list) {
            throw createListNotFoundError();
        }
    }

    async function listLists(user) {
        const lists = await favoriteHotelListRepository.listByUser(user.id);
        return { lists: lists.map(presentFavoriteHotelList) };
    }

    async function createList(user, { name }) {
        try {
            const list = await favoriteHotelListRepository.create({
                userId: user.id,
                name,
            });
            return { list: presentFavoriteHotelList(list) };
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createListAlreadyExistsError();
            }
            throw error;
        }
    }

    async function addHotel(user, listId, { hotelId }) {
        await assertOwnList(user, listId);
        const hotel =
            await favoriteHotelListRepository.findPublishedHotel(hotelId);
        if (!hotel) {
            throw createHotelNotFoundError();
        }
        try {
            const item = await favoriteHotelListRepository.createItem({
                listId,
                hotelId,
            });
            return { item: presentFavoriteHotelItem(item) };
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createItemAlreadyExistsError();
            }
            throw error;
        }
    }

    async function removeItem(user, listId, itemId) {
        await assertOwnList(user, listId);
        const item = await favoriteHotelListRepository.findItemInList(
            itemId,
            listId,
        );
        if (!item) {
            throw createItemNotFoundError();
        }
        const isDeleted = await favoriteHotelListRepository.deleteItemInList(
            itemId,
            listId,
        );
        if (!isDeleted) {
            throw createItemNotFoundError();
        }
        return { item: presentFavoriteHotelItem(item) };
    }

    return Object.freeze({ listLists, createList, addHotel, removeItem });
}

export const favoriteHotelListService = createFavoriteHotelListService({
    favoriteHotelListRepository: defaultFavoriteHotelListRepository,
});
