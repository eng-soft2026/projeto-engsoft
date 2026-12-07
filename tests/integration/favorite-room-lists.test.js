import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { favoriteHotelListService } from "../../src/services/favorite-hotel-list-service.js";
import { favoriteRoomListService } from "../../src/services/favorite-room-list-service.js";
import { buildFavoriteListInput } from "../helpers/factories/favorite-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

async function createRoomInHotelWithStatus(owner, status) {
    const { hotel, unit } = await createHotelWithUnit(owner);
    const roomType = await createRoomType(owner, hotel.id);
    const room = await createRoom(owner, unit.id, roomType.id);
    await getPrisma().hotel.update({
        where: { id: hotel.id },
        data: { status },
    });
    return { hotel, room };
}

describe("favorite room lists (integration)", () => {
    let customer;
    let otherCustomer;
    let publishedHotel;
    let publicRoom;
    let draftRoom;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        const manager = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        otherCustomer = await createUser({ role: USER_ROLES.CUSTOMER });
        const published = await createRoomInHotelWithStatus(
            manager,
            HOTEL_STATUSES.PUBLISHED,
        );
        publishedHotel = published.hotel;
        publicRoom = published.room;
        const draft = await createRoomInHotelWithStatus(
            manager,
            HOTEL_STATUSES.DRAFT,
        );
        draftRoom = draft.room;
    });

    it("creates a list, adds a public room and removes it", async () => {
        const { list } = await favoriteRoomListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        const { item } = await favoriteRoomListService.addRoom(
            customer,
            list.id,
            { roomId: publicRoom.id },
        );

        const { lists } = await favoriteRoomListService.listLists(customer);
        expect(lists).toHaveLength(1);
        expect(lists[0].items).toEqual([
            expect.objectContaining({
                id: item.id,
                roomId: publicRoom.id,
                hotelId: publishedHotel.id,
                hotelStatus: HOTEL_STATUSES.PUBLISHED,
                isRoomActive: true,
            }),
        ]);

        await favoriteRoomListService.removeItem(customer, list.id, item.id);

        await expect(
            getPrisma().favoriteRoomItem.count({ where: { listId: list.id } }),
        ).resolves.toBe(0);
    });

    it("refuses a duplicate room and a room of an unpublished hotel", async () => {
        const { list } = await favoriteRoomListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        await favoriteRoomListService.addRoom(customer, list.id, {
            roomId: publicRoom.id,
        });

        await expect(
            favoriteRoomListService.addRoom(customer, list.id, {
                roomId: publicRoom.id,
            }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_ITEM_ALREADY_EXISTS,
        });
        await expect(
            favoriteRoomListService.addRoom(customer, list.id, {
                roomId: draftRoom.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
    });

    it("keeps hotel and room lists apart", async () => {
        const input = buildFavoriteListInput();
        const { list: hotelList } = await favoriteHotelListService.createList(
            customer,
            input,
        );
        const { list: roomList } = await favoriteRoomListService.createList(
            customer,
            input,
        );

        await expect(
            favoriteRoomListService.addRoom(customer, hotelList.id, {
                roomId: publicRoom.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteHotelListService.addHotel(customer, roomList.id, {
                hotelId: publishedHotel.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteRoomListService.listLists(customer),
        ).resolves.toMatchObject({ lists: [{ id: roomList.id, items: [] }] });
        await expect(
            favoriteHotelListService.listLists(customer),
        ).resolves.toMatchObject({ lists: [{ id: hotelList.id, items: [] }] });
    });

    it("answers 404 for another user's list", async () => {
        const { list } = await favoriteRoomListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        const { item } = await favoriteRoomListService.addRoom(
            customer,
            list.id,
            { roomId: publicRoom.id },
        );

        await expect(
            favoriteRoomListService.addRoom(otherCustomer, list.id, {
                roomId: publicRoom.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteRoomListService.removeItem(otherCustomer, list.id, item.id),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteRoomListService.listLists(otherCustomer),
        ).resolves.toEqual({ lists: [] });
    });
});
