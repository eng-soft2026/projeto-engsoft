import { act, renderHook, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFavoriteLists } from "../../src/hooks/use-favorite-lists.js";
import { ApiError, apiFetch } from "../../src/lib/api-client.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { FAVORITE_KINDS } from "../../src/modules/favorites/favorite-lists.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const HOTEL_ID = "hotel-1";
const SAVED_ITEM = Object.freeze({
    id: "item-1",
    listId: "list-1",
    hotelId: HOTEL_ID,
});
const EMPTY_LIST = Object.freeze({ id: "list-1", name: "Praia", items: [] });

function createDeferred() {
    let resolve;
    let reject;
    const promise = new Promise((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

async function renderLoaded(lists) {
    apiFetch.mockResolvedValueOnce({ lists });
    const view = renderHook(() =>
        useFavoriteLists({
            kind: FAVORITE_KINDS.HOTEL,
            targetId: HOTEL_ID,
            isEnabled: true,
        }),
    );
    await waitFor(() => expect(view.result.current.lists).toEqual(lists));
    return view;
}

describe("useFavoriteLists", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("does not load the lists when disabled", () => {
        const { result } = renderHook(() =>
            useFavoriteLists({
                kind: FAVORITE_KINDS.HOTEL,
                targetId: HOTEL_ID,
                isEnabled: false,
            }),
        );

        expect(result.current.lists).toBeNull();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("loads the lists of the kind", async () => {
        await renderLoaded([EMPTY_LIST]);

        expect(apiFetch).toHaveBeenCalledWith("/api/favorite-hotel-lists");
    });

    it("adds the item optimistically and keeps the server item", async () => {
        const { result } = await renderLoaded([EMPTY_LIST]);
        const request = createDeferred();
        apiFetch.mockReturnValueOnce(request.promise);

        let toggle;
        act(() => {
            toggle = result.current.toggleList(EMPTY_LIST);
        });

        expect(result.current.lists[0].items).toEqual([
            expect.objectContaining({ hotelId: HOTEL_ID, isPending: true }),
        ]);
        expect(result.current.busyListIds.has("list-1")).toBe(true);

        await act(async () => {
            request.resolve({ item: SAVED_ITEM });
            await toggle;
        });

        expect(apiFetch).toHaveBeenLastCalledWith(
            "/api/favorite-hotel-lists/list-1/items",
            { method: "POST", body: { hotelId: HOTEL_ID } },
        );
        expect(result.current.lists[0].items).toEqual([SAVED_ITEM]);
        expect(result.current.busyListIds.has("list-1")).toBe(false);
    });

    it("rolls the optimistic add back when the server refuses", async () => {
        const { result } = await renderLoaded([EMPTY_LIST]);
        const error = new ApiError({
            code: ERROR_CODES.HOTEL_NOT_FOUND,
            message: "Hotel não encontrado.",
            status: 404,
        });
        apiFetch.mockRejectedValueOnce(error);

        await act(async () => {
            await result.current.toggleList(EMPTY_LIST);
        });

        expect(result.current.lists[0].items).toEqual([]);
        expect(toast.error).toHaveBeenCalledWith("Hotel não encontrado.");
    });

    it("removes the item optimistically and restores it on error", async () => {
        const list = { ...EMPTY_LIST, items: [SAVED_ITEM] };
        const { result } = await renderLoaded([list]);
        const request = createDeferred();
        apiFetch.mockReturnValueOnce(request.promise);

        let toggle;
        act(() => {
            toggle = result.current.toggleList(list);
        });

        expect(result.current.lists[0].items).toEqual([]);

        await act(async () => {
            request.reject(
                new ApiError({
                    code: ERROR_CODES.INTERNAL_ERROR,
                    status: 500,
                }),
            );
            await toggle;
        });

        expect(apiFetch).toHaveBeenLastCalledWith(
            "/api/favorite-hotel-lists/list-1/items/item-1",
            { method: "DELETE" },
        );
        expect(result.current.lists[0].items).toEqual([SAVED_ITEM]);
        expect(toast.error).toHaveBeenCalledTimes(1);
    });

    it("creates a list and saves the target in it", async () => {
        const { result } = await renderLoaded([]);
        apiFetch
            .mockResolvedValueOnce({ list: EMPTY_LIST })
            .mockResolvedValueOnce({ item: SAVED_ITEM });

        await act(async () => {
            await result.current.createListWithTarget("Praia");
        });

        expect(apiFetch).toHaveBeenCalledWith("/api/favorite-hotel-lists", {
            method: "POST",
            body: { name: "Praia" },
        });
        expect(result.current.lists).toEqual([
            { ...EMPTY_LIST, items: [SAVED_ITEM] },
        ]);
    });

    it("exposes the load error", async () => {
        apiFetch.mockRejectedValueOnce(
            new ApiError({ code: ERROR_CODES.INTERNAL_ERROR, status: 500 }),
        );
        const { result } = renderHook(() =>
            useFavoriteLists({
                kind: FAVORITE_KINDS.ROOM,
                targetId: "room-1",
                isEnabled: true,
            }),
        );

        await waitFor(() => expect(result.current.loadError).toBeTruthy());
        expect(apiFetch).toHaveBeenCalledWith("/api/favorite-room-lists");
    });
});
