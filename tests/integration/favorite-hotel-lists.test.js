import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { favoriteHotelListService } from "../../src/services/favorite-hotel-list-service.js";
import { buildFavoriteListInput } from "../helpers/factories/favorite-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createDraftHotel,
    createManager,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

async function createHotelWithStatus(owner, status) {
    const hotel = await createDraftHotel(owner);
    await getPrisma().hotel.update({
        where: { id: hotel.id },
        data: { status },
    });
    return hotel;
}

describe("favorite hotel lists (integration)", () => {
    let customer;
    let otherCustomer;
    let publishedHotel;
    let draftHotel;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        const manager = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        otherCustomer = await createUser({ role: USER_ROLES.CUSTOMER });
        publishedHotel = await createHotelWithStatus(
            manager,
            HOTEL_STATUSES.PUBLISHED,
        );
        draftHotel = await createHotelWithStatus(manager, HOTEL_STATUSES.DRAFT);
    });

    it("creates a list, adds a published hotel and removes it", async () => {
        const { list } = await favoriteHotelListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        const { item } = await favoriteHotelListService.addHotel(
            customer,
            list.id,
            { hotelId: publishedHotel.id },
        );

        const { lists } = await favoriteHotelListService.listLists(customer);
        expect(lists).toHaveLength(1);
        expect(lists[0].items).toEqual([
            expect.objectContaining({
                id: item.id,
                hotelId: publishedHotel.id,
                hotelStatus: HOTEL_STATUSES.PUBLISHED,
            }),
        ]);

        await favoriteHotelListService.removeItem(customer, list.id, item.id);

        await expect(
            getPrisma().favoriteHotelItem.count({ where: { listId: list.id } }),
        ).resolves.toBe(0);
    });

    it("refuses a repeated name for the same user and accepts it for another", async () => {
        const input = buildFavoriteListInput();
        await favoriteHotelListService.createList(customer, input);

        await expect(
            favoriteHotelListService.createList(customer, input),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS,
        });
        await expect(
            favoriteHotelListService.createList(otherCustomer, input),
        ).resolves.toMatchObject({ list: { name: input.name } });
    });

    it("refuses a duplicate hotel and a hotel that is not published", async () => {
        const { list } = await favoriteHotelListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        await favoriteHotelListService.addHotel(customer, list.id, {
            hotelId: publishedHotel.id,
        });

        await expect(
            favoriteHotelListService.addHotel(customer, list.id, {
                hotelId: publishedHotel.id,
            }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.FAVORITE_ITEM_ALREADY_EXISTS,
        });
        await expect(
            favoriteHotelListService.addHotel(customer, list.id, {
                hotelId: draftHotel.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
    });

    it("answers 404 for another user's list", async () => {
        const { list } = await favoriteHotelListService.createList(
            customer,
            buildFavoriteListInput(),
        );
        const { item } = await favoriteHotelListService.addHotel(
            customer,
            list.id,
            { hotelId: publishedHotel.id },
        );

        await expect(
            favoriteHotelListService.addHotel(otherCustomer, list.id, {
                hotelId: publishedHotel.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteHotelListService.removeItem(
                otherCustomer,
                list.id,
                item.id,
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.FAVORITE_LIST_NOT_FOUND });
        await expect(
            favoriteHotelListService.listLists(otherCustomer),
        ).resolves.toEqual({ lists: [] });
    });
});
