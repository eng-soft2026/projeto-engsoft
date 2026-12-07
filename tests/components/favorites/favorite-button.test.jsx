import { screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    ApiError,
    apiFetch,
    redirectToLogin,
} from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { FavoriteButton } from "../../../src/modules/favorites/components/favorite-button.jsx";
import { FAVORITE_KINDS } from "../../../src/modules/favorites/favorite-lists.js";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
    redirectToLogin: vi.fn(),
}));

const ROOM_ID = "room-1";
const LIST = Object.freeze({ id: "list-1", name: "Férias", items: [] });
const SAVED_ITEM = Object.freeze({
    id: "item-1",
    listId: "list-1",
    roomId: ROOM_ID,
});

function renderButton(props = {}) {
    return renderWithUser(
        <FavoriteButton
            kind={FAVORITE_KINDS.ROOM}
            targetId={ROOM_ID}
            targetName="Quarto 101"
            isSignedIn
            isCustomer
            {...props}
        />,
    );
}

describe("FavoriteButton", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("sends a visitor to login without calling the API", async () => {
        const { user } = renderButton({ isSignedIn: false, isCustomer: false });

        await user.click(screen.getByRole("button", { name: "Favoritar" }));

        expect(redirectToLogin).toHaveBeenCalledTimes(1);
        expect(apiFetch).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("is hidden for a signed-in user who is not a customer", () => {
        renderButton({ isCustomer: false });

        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("shows the filled heart when the room is in a list", async () => {
        apiFetch.mockResolvedValueOnce({
            lists: [{ ...LIST, items: [SAVED_ITEM] }],
        });
        renderButton();

        expect(
            await screen.findByRole("button", { name: "Favoritado" }),
        ).toHaveAttribute("aria-pressed", "true");
    });

    it("saves the room in a list chosen in the drawer", async () => {
        apiFetch
            .mockResolvedValueOnce({ lists: [LIST] })
            .mockResolvedValueOnce({ item: SAVED_ITEM });
        const { user } = renderButton();

        await user.click(screen.getByRole("button", { name: "Favoritar" }));
        await user.click(
            await screen.findByRole("checkbox", { name: "Férias" }),
        );

        expect(apiFetch).toHaveBeenLastCalledWith(
            "/api/favorite-room-lists/list-1/items",
            { method: "POST", body: { roomId: ROOM_ID } },
        );
        await waitFor(() =>
            expect(
                screen.getByRole("checkbox", { name: "Férias" }),
            ).toBeChecked(),
        );
        expect(
            screen.getByRole("button", { name: "Favoritado" }),
        ).toBeInTheDocument();
    });

    it("unchecks the list again when saving fails", async () => {
        apiFetch.mockResolvedValueOnce({ lists: [LIST] }).mockRejectedValueOnce(
            new ApiError({
                code: ERROR_CODES.ROOM_NOT_FOUND,
                message: "Quarto não encontrado.",
                status: 404,
            }),
        );
        const { user } = renderButton();

        await user.click(screen.getByRole("button", { name: "Favoritar" }));
        await user.click(
            await screen.findByRole("checkbox", { name: "Férias" }),
        );

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith("Quarto não encontrado."),
        );
        expect(
            screen.getByRole("checkbox", { name: "Férias" }),
        ).not.toBeChecked();
    });

    it("creates a list and saves the room in it", async () => {
        apiFetch
            .mockResolvedValueOnce({ lists: [] })
            .mockResolvedValueOnce({ list: LIST })
            .mockResolvedValueOnce({ item: SAVED_ITEM });
        const { user } = renderButton();

        await user.click(screen.getByRole("button", { name: "Favoritar" }));
        expect(
            await screen.findByText(/ainda não tem listas/),
        ).toBeInTheDocument();
        await user.type(screen.getByLabelText("Nova lista"), "Férias");
        await user.click(
            screen.getByRole("button", { name: "Criar lista e salvar" }),
        );

        expect(apiFetch).toHaveBeenCalledWith("/api/favorite-room-lists", {
            method: "POST",
            body: { name: "Férias" },
        });
        await waitFor(() =>
            expect(
                screen.getByRole("checkbox", { name: "Férias" }),
            ).toBeChecked(),
        );
        expect(screen.getByLabelText("Nova lista")).toHaveValue("");
    });

    it("shows the error of a duplicate list name", async () => {
        apiFetch.mockResolvedValueOnce({ lists: [] }).mockRejectedValueOnce(
            new ApiError({
                code: ERROR_CODES.FAVORITE_LIST_ALREADY_EXISTS,
                message: "Você já tem uma lista com esse nome.",
                status: 409,
            }),
        );
        const { user } = renderButton();

        await user.click(screen.getByRole("button", { name: "Favoritar" }));
        await user.type(await screen.findByLabelText("Nova lista"), "Férias");
        await user.click(
            screen.getByRole("button", { name: "Criar lista e salvar" }),
        );

        expect(
            await screen.findByText("Você já tem uma lista com esse nome."),
        ).toBeInTheDocument();
    });

    it("validates an empty list name without calling the API", async () => {
        apiFetch.mockResolvedValueOnce({ lists: [] });
        const { user } = renderButton();

        await user.click(screen.getByRole("button", { name: "Favoritar" }));
        await user.click(
            await screen.findByRole("button", { name: "Criar lista e salvar" }),
        );

        expect(
            screen.getByText("Informe o nome da lista."),
        ).toBeInTheDocument();
        expect(apiFetch).toHaveBeenCalledTimes(1);
    });
});
