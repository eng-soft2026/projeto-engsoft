import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "../../../../src/app/api/favorite-hotel-lists/[id]/items/[itemId]/route.js";
import { POST as POST_ITEM } from "../../../../src/app/api/favorite-hotel-lists/[id]/items/route.js";
import {
    GET,
    POST,
} from "../../../../src/app/api/favorite-hotel-lists/route.js";
import { ConflictError, NotFoundError } from "../../../../src/lib/errors.js";
import {
    HOTEL_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, listLists, createList, addHotel, removeItem } = vi.hoisted(
    () => ({
        requireRole: vi.fn(),
        listLists: vi.fn(),
        createList: vi.fn(),
        addHotel: vi.fn(),
        removeItem: vi.fn(),
    }),
);

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/favorite-hotel-list-service.js", () => ({
    favoriteHotelListService: { listLists, createList, addHotel, removeItem },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const LIST_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";
const ITEM_ID = "9e215d0b-8b7d-4c6a-9e21-3f1c2a4e7a1c";
const LISTS_URL = "http://localhost/api/favorite-hotel-lists";
const ITEMS_URL = `${LISTS_URL}/${LIST_ID}/items`;

function createItemContext(id = LIST_ID, itemId = ITEM_ID) {
    return { params: Promise.resolve({ id, itemId }) };
}

describe("/api/favorite-hotel-lists", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
    });

    it("GET lists the customer's lists", async () => {
        listLists.mockResolvedValue({ lists: [] });

        const response = await GET(new Request(LISTS_URL));

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({ lists: [] });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(listLists).toHaveBeenCalledWith(CUSTOMER);
    });

    it("POST creates a list with the trimmed name", async () => {
        createList.mockResolvedValue({ list: { id: LIST_ID } });

        const response = await POST(
            createJsonRequest(LISTS_URL, "POST", { name: "  Praias  " }),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            list: { id: LIST_ID },
        });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(createList).toHaveBeenCalledWith(CUSTOMER, { name: "Praias" });
    });

    it.each([
        ["no name", {}],
        ["a name over 100 characters", { name: "a".repeat(101) }],
        ["another key", { name: "Praias", userId: LIST_ID }],
    ])("POST answers 400 for %s", async (_, body) => {
        const response = await POST(createJsonRequest(LISTS_URL, "POST", body));

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
        expect(createList).not.toHaveBeenCalled();
    });

    it("POST answers 409 FAVORITE_LIST_ALREADY_EXISTS for a repeated name", async () => {
        createList.mockRejectedValue(
            new ConflictError(
                "FAVORITE_LIST_ALREADY_EXISTS",
                "Você já tem uma lista de favoritos com este nome.",
            ),
        );

        const response = await POST(
            createJsonRequest(LISTS_URL, "POST", { name: "Praias" }),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "FAVORITE_LIST_ALREADY_EXISTS",
        );
    });
});

describe("POST /api/favorite-hotel-lists/:id/items", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
    });

    it("adds the hotel to the list", async () => {
        addHotel.mockResolvedValue({ item: { id: ITEM_ID } });

        const response = await POST_ITEM(
            createJsonRequest(ITEMS_URL, "POST", { hotelId: HOTEL_ID }),
            createRouteContext(LIST_ID),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            item: { id: ITEM_ID },
        });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(addHotel).toHaveBeenCalledWith(CUSTOMER, LIST_ID, {
            hotelId: HOTEL_ID,
        });
    });

    it("answers 400 for a list id that is not a UUID", async () => {
        const response = await POST_ITEM(
            createJsonRequest(ITEMS_URL, "POST", { hotelId: HOTEL_ID }),
            createRouteContext("list-1"),
        );

        expect(response.status).toBe(400);
        expect(addHotel).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_LIST_NOT_FOUND for another user's list", async () => {
        addHotel.mockRejectedValue(
            new NotFoundError(
                "FAVORITE_LIST_NOT_FOUND",
                "Lista de favoritos não encontrada.",
            ),
        );

        const response = await POST_ITEM(
            createJsonRequest(ITEMS_URL, "POST", { hotelId: HOTEL_ID }),
            createRouteContext(LIST_ID),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe(
            "FAVORITE_LIST_NOT_FOUND",
        );
    });

    it("answers 409 FAVORITE_ITEM_ALREADY_EXISTS for a duplicate hotel", async () => {
        addHotel.mockRejectedValue(
            new ConflictError(
                "FAVORITE_ITEM_ALREADY_EXISTS",
                "Este hotel já está nesta lista.",
            ),
        );

        const response = await POST_ITEM(
            createJsonRequest(ITEMS_URL, "POST", { hotelId: HOTEL_ID }),
            createRouteContext(LIST_ID),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "FAVORITE_ITEM_ALREADY_EXISTS",
        );
    });
});

describe("DELETE /api/favorite-hotel-lists/:id/items/:itemId", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
    });

    it("removes the item", async () => {
        removeItem.mockResolvedValue({ item: { id: ITEM_ID } });

        const response = await DELETE(
            new Request(`${ITEMS_URL}/${ITEM_ID}`, { method: "DELETE" }),
            createItemContext(),
        );

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({
            item: { id: ITEM_ID },
        });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(removeItem).toHaveBeenCalledWith(CUSTOMER, LIST_ID, ITEM_ID);
    });

    it("answers 400 for an item id that is not a UUID", async () => {
        const response = await DELETE(
            new Request(`${ITEMS_URL}/item-1`, { method: "DELETE" }),
            createItemContext(LIST_ID, "item-1"),
        );

        expect(response.status).toBe(400);
        expect(removeItem).not.toHaveBeenCalled();
    });

    it("answers 404 FAVORITE_ITEM_NOT_FOUND for an item outside the list", async () => {
        removeItem.mockRejectedValue(
            new NotFoundError(
                "FAVORITE_ITEM_NOT_FOUND",
                "Favorito não encontrado.",
            ),
        );

        const response = await DELETE(
            new Request(`${ITEMS_URL}/${ITEM_ID}`, { method: "DELETE" }),
            createItemContext(),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe(
            "FAVORITE_ITEM_NOT_FOUND",
        );
    });
});
