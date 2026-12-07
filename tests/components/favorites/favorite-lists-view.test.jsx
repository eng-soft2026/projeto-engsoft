import { screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    FavoriteListsView,
    FavoriteTabsNav,
} from "../../../src/modules/favorites/components/favorite-lists-view.jsx";
import {
    FAVORITE_KINDS,
    FAVORITE_TABS,
} from "../../../src/modules/favorites/favorite-lists.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const HOTEL_LIST = Object.freeze({
    id: "list-1",
    name: "Praia",
    items: [
        {
            id: "item-1",
            listId: "list-1",
            hotelId: "hotel-1",
            hotelName: "Pousada Serra Azul",
            hotelStatus: "PUBLISHED",
        },
        {
            id: "item-2",
            listId: "list-1",
            hotelId: "hotel-2",
            hotelName: "Hotel Fechado",
            hotelStatus: "BLOCKED",
        },
    ],
});
const ROOM_LIST = Object.freeze({
    id: "list-2",
    name: "Quartos bons",
    items: [
        {
            id: "item-3",
            listId: "list-2",
            roomId: "room-1",
            roomNumber: "101",
            roomTypeName: "Duplo",
            isRoomActive: true,
            unitName: "Centro",
            hotelName: "Pousada Serra Azul",
            hotelStatus: "PUBLISHED",
        },
    ],
});

describe("FavoriteTabsNav", () => {
    it("marks the current tab", () => {
        renderWithUser(<FavoriteTabsNav tab={FAVORITE_TABS.ROOMS} />);

        expect(screen.getByRole("link", { name: "Quartos" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(screen.getByRole("link", { name: "Hotéis" })).toHaveAttribute(
            "href",
            "/favorites?tab=hotels",
        );
    });
});

describe("FavoriteListsView", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the empty state without lists", () => {
        renderWithUser(
            <FavoriteListsView kind={FAVORITE_KINDS.HOTEL} lists={[]} />,
        );

        expect(screen.getByText("Nenhuma lista ainda")).toBeInTheDocument();
    });

    it("lists hotel items and flags the unavailable ones", () => {
        renderWithUser(
            <FavoriteListsView
                kind={FAVORITE_KINDS.HOTEL}
                lists={[HOTEL_LIST]}
            />,
        );

        expect(
            screen.getByRole("link", { name: "Pousada Serra Azul" }),
        ).toHaveAttribute("href", "/hotels/hotel-1");
        expect(
            screen.queryByRole("link", { name: "Hotel Fechado" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("Indisponível")).toBeInTheDocument();
        expect(screen.getByText("2 itens")).toBeInTheDocument();
    });

    it("lists room items with hotel and unit", () => {
        renderWithUser(
            <FavoriteListsView
                kind={FAVORITE_KINDS.ROOM}
                lists={[ROOM_LIST]}
            />,
        );

        expect(
            screen.getByRole("link", { name: "Quarto 101 · Duplo" }),
        ).toHaveAttribute("href", "/rooms/room-1");
        expect(
            screen.getByText("Pousada Serra Azul · Centro"),
        ).toBeInTheDocument();
    });

    it("removes an item and refreshes the page", async () => {
        apiFetch.mockResolvedValueOnce({ item: HOTEL_LIST.items[0] });
        const { user } = renderWithUser(
            <FavoriteListsView
                kind={FAVORITE_KINDS.HOTEL}
                lists={[HOTEL_LIST]}
            />,
        );

        await user.click(
            screen.getByRole("button", {
                name: "Remover Pousada Serra Azul da lista",
            }),
        );

        expect(apiFetch).toHaveBeenCalledWith(
            "/api/favorite-hotel-lists/list-1/items/item-1",
            { method: "DELETE" },
        );
        await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
        expect(toast.success).toHaveBeenCalledWith("Favorito removido.");
    });

    it("shows the error when removing fails", async () => {
        apiFetch.mockRejectedValueOnce(
            new ApiError({
                code: ERROR_CODES.FAVORITE_ITEM_NOT_FOUND,
                message: "Favorito não encontrado.",
                status: 404,
            }),
        );
        const { user } = renderWithUser(
            <FavoriteListsView
                kind={FAVORITE_KINDS.HOTEL}
                lists={[HOTEL_LIST]}
            />,
        );

        await user.click(
            screen.getByRole("button", {
                name: "Remover Pousada Serra Azul da lista",
            }),
        );

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(
                "Favorito não encontrado.",
            ),
        );
        expect(router.refresh).not.toHaveBeenCalled();
    });

    it("creates a list of the current kind", async () => {
        apiFetch.mockResolvedValueOnce({ list: { ...ROOM_LIST, items: [] } });
        const { user } = renderWithUser(
            <FavoriteListsView kind={FAVORITE_KINDS.ROOM} lists={[]} />,
        );

        await user.type(screen.getByLabelText("Nova lista"), "Quartos bons");
        await user.click(screen.getByRole("button", { name: "Criar lista" }));

        await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
        expect(apiFetch).toHaveBeenCalledWith("/api/favorite-room-lists", {
            method: "POST",
            body: { name: "Quartos bons" },
        });
        expect(toast.success).toHaveBeenCalledWith("Lista criada.");
        expect(screen.getByLabelText("Nova lista")).toHaveValue("");
    });
});
