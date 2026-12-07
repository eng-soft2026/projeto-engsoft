import { describe, expect, it } from "vitest";
import {
    addItemToList,
    buildAddFavoriteRequest,
    buildCreateFavoriteListRequest,
    buildFavoritesHref,
    buildPendingItem,
    buildRemoveFavoriteRequest,
    describeFavoriteItem,
    FAVORITE_KINDS,
    FAVORITE_TABS,
    findListItem,
    formatFavoriteCount,
    getTabKind,
    isFavoriteItemAvailable,
    isTargetFavorited,
    parseFavoriteTab,
    removeItemFromList,
    replaceListItem,
} from "../../../src/modules/favorites/favorite-lists.js";

const HOTEL_ITEM = Object.freeze({
    id: "item-1",
    listId: "list-1",
    hotelId: "hotel-1",
    hotelName: "Pousada Serra Azul",
    hotelStatus: "PUBLISHED",
});
const LISTS = Object.freeze([
    Object.freeze({ id: "list-1", name: "Praia", items: [HOTEL_ITEM] }),
    Object.freeze({ id: "list-2", name: "Serra", items: [] }),
]);

describe("favorite requests", () => {
    it("builds the hotel and room item requests", () => {
        expect(
            buildAddFavoriteRequest(FAVORITE_KINDS.HOTEL, "list-1", "hotel-1"),
        ).toEqual({
            path: "/api/favorite-hotel-lists/list-1/items",
            options: { method: "POST", body: { hotelId: "hotel-1" } },
        });
        expect(
            buildAddFavoriteRequest(FAVORITE_KINDS.ROOM, "list-1", "room-1"),
        ).toEqual({
            path: "/api/favorite-room-lists/list-1/items",
            options: { method: "POST", body: { roomId: "room-1" } },
        });
        expect(
            buildRemoveFavoriteRequest(FAVORITE_KINDS.ROOM, "list-1", "item-1"),
        ).toEqual({
            path: "/api/favorite-room-lists/list-1/items/item-1",
            options: { method: "DELETE" },
        });
        expect(
            buildCreateFavoriteListRequest(FAVORITE_KINDS.HOTEL, "Praia"),
        ).toEqual({
            path: "/api/favorite-hotel-lists",
            options: { method: "POST", body: { name: "Praia" } },
        });
    });

    it("rejects an unknown kind", () => {
        expect(() => buildCreateFavoriteListRequest("unit", "x")).toThrow(
            TypeError,
        );
    });
});

describe("favorite list state", () => {
    it("finds the item of a target and whether it is favorited", () => {
        expect(findListItem(FAVORITE_KINDS.HOTEL, LISTS[0], "hotel-1")).toBe(
            HOTEL_ITEM,
        );
        expect(findListItem(FAVORITE_KINDS.HOTEL, LISTS[1], "hotel-1")).toBe(
            null,
        );
        expect(isTargetFavorited(FAVORITE_KINDS.HOTEL, LISTS, "hotel-1")).toBe(
            true,
        );
        expect(isTargetFavorited(FAVORITE_KINDS.HOTEL, LISTS, "hotel-2")).toBe(
            false,
        );
    });

    it("adds, replaces and removes items without mutating the lists", () => {
        const pending = buildPendingItem(
            FAVORITE_KINDS.HOTEL,
            "list-2",
            "hotel-1",
        );
        const added = addItemToList(LISTS, "list-2", pending);
        const saved = { ...HOTEL_ITEM, id: "item-2", listId: "list-2" };
        const replaced = replaceListItem(added, "list-2", pending.id, saved);
        const removed = removeItemFromList(replaced, "list-2", "item-2");

        expect(pending).toMatchObject({ hotelId: "hotel-1", isPending: true });
        expect(added[1].items).toEqual([pending]);
        expect(replaced[1].items).toEqual([saved]);
        expect(removed[1].items).toEqual([]);
        expect(removed[0]).toBe(LISTS[0]);
        expect(LISTS[1].items).toEqual([]);
    });
});

describe("favorite tabs", () => {
    it("defaults to hotels and maps tabs to kinds", () => {
        expect(parseFavoriteTab({})).toBe(FAVORITE_TABS.HOTELS);
        expect(parseFavoriteTab({ tab: "other" })).toBe(FAVORITE_TABS.HOTELS);
        expect(parseFavoriteTab({ tab: ["rooms"] })).toBe(FAVORITE_TABS.ROOMS);
        expect(getTabKind(FAVORITE_TABS.ROOMS)).toBe(FAVORITE_KINDS.ROOM);
        expect(getTabKind(FAVORITE_TABS.HOTELS)).toBe(FAVORITE_KINDS.HOTEL);
        expect(buildFavoritesHref(FAVORITE_TABS.ROOMS)).toBe(
            "/favorites?tab=rooms",
        );
    });
});

describe("favorite item presentation", () => {
    const ROOM_ITEM = Object.freeze({
        id: "item-3",
        roomId: "room-1",
        roomNumber: "101",
        roomTypeName: "Duplo",
        isRoomActive: true,
        unitName: "Centro",
        hotelName: "Pousada Serra Azul",
        hotelStatus: "PUBLISHED",
    });

    it("describes hotel and room items with their links", () => {
        expect(describeFavoriteItem(FAVORITE_KINDS.HOTEL, HOTEL_ITEM)).toEqual({
            title: "Pousada Serra Azul",
            subtitle: null,
            href: "/hotels/hotel-1",
        });
        expect(describeFavoriteItem(FAVORITE_KINDS.ROOM, ROOM_ITEM)).toEqual({
            title: "Quarto 101 · Duplo",
            subtitle: "Pousada Serra Azul · Centro",
            href: "/rooms/room-1",
        });
    });

    it("marks items that left the catalog as unavailable", () => {
        expect(isFavoriteItemAvailable(FAVORITE_KINDS.HOTEL, HOTEL_ITEM)).toBe(
            true,
        );
        expect(
            isFavoriteItemAvailable(FAVORITE_KINDS.HOTEL, {
                ...HOTEL_ITEM,
                hotelStatus: "BLOCKED",
            }),
        ).toBe(false);
        expect(
            isFavoriteItemAvailable(FAVORITE_KINDS.ROOM, {
                ...ROOM_ITEM,
                isRoomActive: false,
            }),
        ).toBe(false);
    });

    it("formats the item count", () => {
        expect(formatFavoriteCount(1)).toBe("1 item");
        expect(formatFavoriteCount(3)).toBe("3 itens");
    });
});
