import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createFavoriteHotelListService } from "../../src/services/favorite-hotel-list-service.js";

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const CREATED_AT = new Date("2026-12-01T12:00:00.000Z");
const UNIQUE_ERROR = Object.assign(new Error("unique"), { code: "P2002" });

function buildItem(overrides = {}) {
    return {
        id: "item-1",
        listId: "list-1",
        hotelId: "hotel-1",
        createdAt: CREATED_AT,
        hotel: { name: "Hotel Mar", status: "PUBLISHED" },
        ...overrides,
    };
}

function createWorld({
    ownList = { id: "list-1" },
    publishedHotel = { id: "hotel-1" },
    item = buildItem(),
    isDeleted = true,
    createError,
    createItemError,
} = {}) {
    const favoriteHotelListRepository = {
        listByUser: vi.fn(async () => [
            {
                id: "list-1",
                name: "Praias",
                createdAt: CREATED_AT,
                items: [
                    buildItem({
                        hotel: { name: "Hotel Mar", status: "BLOCKED" },
                    }),
                ],
            },
        ]),
        create: vi.fn(async (data) => {
            if (createError) {
                throw createError;
            }
            return { id: "list-2", name: data.name, createdAt: CREATED_AT };
        }),
        findByIdForUser: vi.fn(async () => ownList),
        findPublishedHotel: vi.fn(async () => publishedHotel),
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
        favoriteHotelListRepository,
        service: createFavoriteHotelListService({
            favoriteHotelListRepository,
        }),
    };
}

const PRESENTED_ITEM = Object.freeze({
    id: "item-1",
    listId: "list-1",
    hotelId: "hotel-1",
    hotelName: "Hotel Mar",
    hotelStatus: "PUBLISHED",
    createdAt: CREATED_AT,
});

describe("favoriteHotelListService.listLists", () => {
    it("lists the customer's lists and keeps items of unpublished hotels", async () => {
        const { service, favoriteHotelListRepository } = createWorld();

        const result = await service.listLists(CUSTOMER);

        expect(result).toEqual({
            lists: [
                {
                    id: "list-1",
                    name: "Praias",
                    createdAt: CREATED_AT,
                    items: [{ ...PRESENTED_ITEM, hotelStatus: "BLOCKED" }],
                },
            ],
        });
        expect(favoriteHotelListRepository.listByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
        );
    });
});

describe("favoriteHotelListService.createList", () => {
    it("creates an empty list owned by the customer", async () => {
        const { service, favoriteHotelListRepository } = createWorld();

        const result = await service.createList(CUSTOMER, { name: "Serra" });

        expect(result).toEqual({
            list: {
                id: "list-2",
                name: "Serra",
                createdAt: CREATED_AT,
                items: [],
            },
        });
        expect(favoriteHotelListRepository.create).toHaveBeenCalledWith({
            userId: CUSTOMER.id,
            name: "Serra",
        });
    });

    it("answers 409 FAVORITE_LIST_ALREADY_EXISTS for a repeated name", async () => {
        const { service } = createWorld({ createError: UNIQUE_ERROR });

        await expect(
            service.createList(CUSTOMER, { name: "Praias" }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS,
        });
    });

    it("rethrows other errors", async () => {
        const failure = new Error("database down");
        const { service } = createWorld({ createError: failure });

        await expect(
            service.createList(CUSTOMER, { name: "Praias" }),
        ).rejects.toBe(failure);
    });
});

describe("favoriteHotelListService.addHotel", () => {
    it("adds a published hotel to the customer's list", async () => {
        const { service, favoriteHotelListRepository } = createWorld();

        const result = await service.addHotel(CUSTOMER, "list-1", {
            hotelId: "hotel-1",
        });

        expect(result).toEqual({ item: PRESENTED_ITEM });
        expect(
            favoriteHotelListRepository.findByIdForUser,
        ).toHaveBeenCalledWith("list-1", CUSTOMER.id);
        expect(favoriteHotelListRepository.createItem).toHaveBeenCalledWith({
            listId: "list-1",
            hotelId: "hotel-1",
        });
    });

    it("answers 404 FAVORITE_LIST_NOT_FOUND for another user's list", async () => {
        const { service, favoriteHotelListRepository } = createWorld({
            ownList: null,
        });

        await expect(
            service.addHotel(CUSTOMER, "list-9", { hotelId: "hotel-1" }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        expect(favoriteHotelListRepository.createItem).not.toHaveBeenCalled();
    });

    it("answers 404 HOTEL_NOT_FOUND for a hotel that is not published", async () => {
        const { service, favoriteHotelListRepository } = createWorld({
            publishedHotel: null,
        });

        await expect(
            service.addHotel(CUSTOMER, "list-1", { hotelId: "hotel-2" }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
        expect(favoriteHotelListRepository.createItem).not.toHaveBeenCalled();
    });

    it("answers 409 FAVORITE_ITEM_ALREADY_EXISTS for a duplicate hotel", async () => {
        const { service } = createWorld({ createItemError: UNIQUE_ERROR });

        await expect(
            service.addHotel(CUSTOMER, "list-1", { hotelId: "hotel-1" }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_ITEM_ALREADY_EXISTS,
        });
    });
});

describe("favoriteHotelListService.removeItem", () => {
    it("removes the item from the customer's list", async () => {
        const { service, favoriteHotelListRepository } = createWorld();

        const result = await service.removeItem(CUSTOMER, "list-1", "item-1");

        expect(result).toEqual({ item: PRESENTED_ITEM });
        expect(
            favoriteHotelListRepository.deleteItemInList,
        ).toHaveBeenCalledWith("item-1", "list-1");
    });

    it("answers 404 FAVORITE_LIST_NOT_FOUND for another user's list", async () => {
        const { service, favoriteHotelListRepository } = createWorld({
            ownList: null,
        });

        await expect(
            service.removeItem(CUSTOMER, "list-9", "item-1"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        expect(
            favoriteHotelListRepository.deleteItemInList,
        ).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_ITEM_NOT_FOUND for an item of another list", async () => {
        const { service, favoriteHotelListRepository } = createWorld({
            item: null,
        });

        await expect(
            service.removeItem(CUSTOMER, "list-1", "item-9"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_ITEM_NOT_FOUND });
        expect(
            favoriteHotelListRepository.deleteItemInList,
        ).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_ITEM_NOT_FOUND when the item is removed concurrently", async () => {
        const { service } = createWorld({ isDeleted: false });

        await expect(
            service.removeItem(CUSTOMER, "list-1", "item-1"),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_ITEM_NOT_FOUND });
    });
});
