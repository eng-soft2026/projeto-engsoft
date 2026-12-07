import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createFavoriteRoomListService } from "../../src/services/favorite-room-list-service.js";

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const CREATED_AT = new Date("2026-12-01T12:00:00.000Z");
const UNIQUE_ERROR = Object.assign(new Error("unique"), { code: "P2002" });

function buildRoom(overrides = {}) {
    return {
        number: "101",
        isActive: true,
        roomType: { name: "Standard" },
        unit: {
            id: "unit-1",
            name: "Unidade Centro",
            hotel: { id: "hotel-1", name: "Hotel Mar", status: "PUBLISHED" },
        },
        ...overrides,
    };
}

function buildItem(overrides = {}) {
    return {
        id: "item-1",
        listId: "list-1",
        roomId: "room-1",
        createdAt: CREATED_AT,
        room: buildRoom(),
        ...overrides,
    };
}

function createWorld({
    ownList = { id: "list-1" },
    publicRoom = { id: "room-1" },
    item = buildItem(),
    isDeleted = true,
    createError,
    createItemError,
} = {}) {
    const favoriteRoomListRepository = {
        listByUser: vi.fn(async () => [
            {
                id: "list-1",
                name: "Quartos com vista",
                createdAt: CREATED_AT,
                items: [buildItem({ room: buildRoom({ isActive: false }) })],
            },
        ]),
        create: vi.fn(async (data) => {
            if (createError) {
                throw createError;
            }
            return { id: "list-2", name: data.name, createdAt: CREATED_AT };
        }),
        findByIdForUser: vi.fn(async () => ownList),
        findPublicRoom: vi.fn(async () => publicRoom),
        createItem: vi.fn(async () => {
            if (createItemError) {
                throw createItemError;
            }
            return buildItem();
        }),
        findItemInList: vi.fn(async () => item),
        deleteItemInList: vi.fn(async () => isDeleted),
    };
    return {
        favoriteRoomListRepository,
        service: createFavoriteRoomListService({ favoriteRoomListRepository }),
    };
}

const PRESENTED_ITEM = Object.freeze({
    id: "item-1",
    listId: "list-1",
    roomId: "room-1",
    roomNumber: "101",
    roomTypeName: "Standard",
    isRoomActive: true,
    unitId: "unit-1",
    unitName: "Unidade Centro",
    hotelId: "hotel-1",
    hotelName: "Hotel Mar",
    hotelStatus: "PUBLISHED",
    createdAt: CREATED_AT,
});

describe("favoriteRoomListService.listLists", () => {
    it("lists the customer's lists and keeps items of inactive rooms", async () => {
        const { service, favoriteRoomListRepository } = createWorld();

        const result = await service.listLists(CUSTOMER);

        expect(result).toEqual({
            lists: [
                {
                    id: "list-1",
                    name: "Quartos com vista",
                    createdAt: CREATED_AT,
                    items: [{ ...PRESENTED_ITEM, isRoomActive: false }],
                },
            ],
        });
        expect(favoriteRoomListRepository.listByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
        );
    });
});

describe("favoriteRoomListService.createList", () => {
    it("creates an empty list owned by the customer", async () => {
        const { service, favoriteRoomListRepository } = createWorld();

        const result = await service.createList(CUSTOMER, { name: "Suítes" });

        expect(result).toEqual({
            list: {
                id: "list-2",
                name: "Suítes",
                createdAt: CREATED_AT,
                items: [],
            },
        });
        expect(favoriteRoomListRepository.create).toHaveBeenCalledWith({
            userId: CUSTOMER.id,
            name: "Suítes",
        });
    });

    it("answers 409 FAVORITE_LIST_ALREADY_EXISTS for a repeated name", async () => {
        const { service } = createWorld({ createError: UNIQUE_ERROR });

        await expect(
            service.createList(CUSTOMER, { name: "Suítes" }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS,
        });
    });

    it("rethrows other errors", async () => {
        const failure = new Error("database down");
        const { service } = createWorld({ createError: failure });

        await expect(
            service.createList(CUSTOMER, { name: "Suítes" }),
        ).rejects.toBe(failure);
    });
});

describe("favoriteRoomListService.addRoom", () => {
    it("adds a public room to the customer's list", async () => {
        const { service, favoriteRoomListRepository } = createWorld();

        const result = await service.addRoom(CUSTOMER, "list-1", {
            roomId: "room-1",
        });

        expect(result).toEqual({ item: PRESENTED_ITEM });
        expect(favoriteRoomListRepository.findByIdForUser).toHaveBeenCalledWith(
            "list-1",
            CUSTOMER.id,
        );
        expect(favoriteRoomListRepository.findPublicRoom).toHaveBeenCalledWith(
            "room-1",
        );
        expect(favoriteRoomListRepository.createItem).toHaveBeenCalledWith({
            listId: "list-1",
            roomId: "room-1",
        });
    });

    it("answers 404 FAVORITE_LIST_NOT_FOUND for another user's list", async () => {
        const { service, favoriteRoomListRepository } = createWorld({
            ownList: null,
        });

        await expect(
            service.addRoom(CUSTOMER, "list-9", { roomId: "room-1" }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        expect(favoriteRoomListRepository.createItem).not.toHaveBeenCalled();
    });

    it("answers 404 ROOM_NOT_FOUND for a room that is not public", async () => {
        const { service, favoriteRoomListRepository } = createWorld({
            publicRoom: null,
        });

        await expect(
            service.addRoom(CUSTOMER, "list-1", { roomId: "room-2" }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
        expect(favoriteRoomListRepository.createItem).not.toHaveBeenCalled();
    });

    it("answers 409 FAVORITE_ITEM_ALREADY_EXISTS for a duplicate room", async () => {
        const { service } = createWorld({ createItemError: UNIQUE_ERROR });

        await expect(
            service.addRoom(CUSTOMER, "list-1", { roomId: "room-1" }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_ITEM_ALREADY_EXISTS,
        });
    });
});

describe("favoriteRoomListService.removeItem", () => {
    it("removes the item from the customer's list", async () => {
        const { service, favoriteRoomListRepository } = createWorld();

        const result = await service.removeItem(CUSTOMER, "list-1", "item-1");

        expect(result).toEqual({ item: PRESENTED_ITEM });
        expect(
            favoriteRoomListRepository.deleteItemInList,
        ).toHaveBeenCalledWith("item-1", "list-1");
    });

    it("answers 404 FAVORITE_LIST_NOT_FOUND for another user's list", async () => {
        const { service, favoriteRoomListRepository } = createWorld({
            ownList: null,
        });

        await expect(
            service.removeItem(CUSTOMER, "list-9", "item-1"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        expect(
            favoriteRoomListRepository.deleteItemInList,
        ).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_ITEM_NOT_FOUND for an item of another list", async () => {
        const { service, favoriteRoomListRepository } = createWorld({
            item: null,
        });

        await expect(
            service.removeItem(CUSTOMER, "list-1", "item-9"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_ITEM_NOT_FOUND });
        expect(
            favoriteRoomListRepository.deleteItemInList,
        ).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_ITEM_NOT_FOUND when the item is removed concurrently", async () => {
        const { service } = createWorld({ isDeleted: false });

        await expect(
            service.removeItem(CUSTOMER, "list-1", "item-1"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_ITEM_NOT_FOUND });
    });
});
