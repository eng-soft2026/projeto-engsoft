import { beforeEach, describe, expect, it, vi } from "vitest";
import CustomerFavoritesPage from "../../../src/app/(customer)/favorites/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import {
    FavoriteListsView,
    FavoriteTabsNav,
} from "../../../src/modules/favorites/components/favorite-lists-view.jsx";

const { requirePageRole, listHotelLists, listRoomLists } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    listHotelLists: vi.fn(),
    listRoomLists: vi.fn(),
}));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/favorite-hotel-list-service.js", () => ({
    favoriteHotelListService: { listLists: listHotelLists },
}));
vi.mock("../../../src/services/favorite-room-list-service.js", () => ({
    favoriteRoomListService: { listLists: listRoomLists },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: USER_ROLES.CUSTOMER });
const HOTEL_LISTS = Object.freeze([{ id: "list-1", name: "Praia", items: [] }]);
const ROOM_LISTS = Object.freeze([{ id: "list-2", name: "Suítes", items: [] }]);

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

describe("CustomerFavoritesPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(CUSTOMER);
        listHotelLists.mockResolvedValue({ lists: HOTEL_LISTS });
        listRoomLists.mockResolvedValue({ lists: ROOM_LISTS });
    });

    it("shows the hotel lists by default", async () => {
        const page = await CustomerFavoritesPage({
            searchParams: Promise.resolve({}),
        });

        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.CUSTOMER]);
        expect(listHotelLists).toHaveBeenCalledWith(CUSTOMER);
        expect(listRoomLists).not.toHaveBeenCalled();
        expect(findElementByType(page, FavoriteTabsNav).props.tab).toBe(
            "hotels",
        );
        expect(findElementByType(page, FavoriteListsView).props).toEqual({
            kind: "hotel",
            lists: HOTEL_LISTS,
        });
    });

    it("shows the room lists on the rooms tab", async () => {
        const page = await CustomerFavoritesPage({
            searchParams: Promise.resolve({ tab: "rooms" }),
        });

        expect(listRoomLists).toHaveBeenCalledWith(CUSTOMER);
        expect(listHotelLists).not.toHaveBeenCalled();
        expect(findElementByType(page, FavoriteListsView).props).toEqual({
            kind: "room",
            lists: ROOM_LISTS,
        });
    });
});
