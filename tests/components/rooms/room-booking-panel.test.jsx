import { screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RESERVATION_HOLD } from "../../../src/constants/reservation-hold.js";
import {
    CHECKOUT_CART_STORAGE_KEY,
    parseStoredCart,
} from "../../../src/modules/checkout/checkout-cart.js";
import {
    CART_FULL_MESSAGE,
    RoomBookingPanel,
} from "../../../src/modules/rooms/components/room-booking-panel.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const STAY = Object.freeze({
    unitId: "unit-1",
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
});

function renderPanel(props = {}) {
    return renderWithUser(
        <RoomBookingPanel
            roomId="room-1"
            {...STAY}
            isBookable
            reason={null}
            {...props}
        />,
    );
}

function readStoredCart() {
    return parseStoredCart(
        window.localStorage.getItem(CHECKOUT_CART_STORAGE_KEY),
    );
}

function storeCart(cart) {
    window.localStorage.setItem(
        CHECKOUT_CART_STORAGE_KEY,
        JSON.stringify(cart),
    );
}

describe("RoomBookingPanel", () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("disables the button and explains why when the room is unavailable", () => {
        renderPanel({
            isBookable: false,
            reason: "Este quarto não está disponível nas datas escolhidas.",
        });

        const button = screen.getByRole("button", { name: "Reservar" });
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription(
            "Este quarto não está disponível nas datas escolhidas.",
        );
    });

    it("adds the room to the cart and shows the in-cart state", async () => {
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Reservar" }));

        expect(readStoredCart()).toEqual({ ...STAY, roomIds: ["room-1"] });
        expect(screen.getByRole("status")).toHaveTextContent("No carrinho");
        expect(screen.getByText("1 quarto no carrinho")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Ir para o checkout" }),
        ).toHaveAttribute("href", "/checkout");
        expect(toast.success).toHaveBeenCalled();
    });

    it("shows the in-cart state for a room already stored", () => {
        storeCart({ ...STAY, roomIds: ["room-0", "room-1"] });

        renderPanel();

        expect(screen.getByRole("status")).toHaveTextContent("No carrinho");
        expect(screen.getByText("2 quartos no carrinho")).toBeInTheDocument();
    });

    it("removes the room from the cart", async () => {
        storeCart({ ...STAY, roomIds: ["room-1"] });
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", { name: "Remover do carrinho" }),
        );

        expect(readStoredCart()).toBeNull();
        expect(screen.getByRole("button", { name: "Reservar" })).toBeEnabled();
    });

    it("asks before replacing a cart of another stay", async () => {
        storeCart({ ...STAY, unitId: "unit-2", roomIds: ["room-9"] });
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Reservar" }));

        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(readStoredCart().unitId).toBe("unit-2");

        await user.click(screen.getByRole("button", { name: "Substituir" }));

        expect(readStoredCart()).toEqual({ ...STAY, roomIds: ["room-1"] });
        expect(screen.getByRole("status")).toHaveTextContent("No carrinho");
    });

    it("keeps the cart when the replacement is cancelled", async () => {
        storeCart({ ...STAY, checkOut: "2027-03-15", roomIds: ["room-9"] });
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Reservar" }));
        await user.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(readStoredCart().roomIds).toEqual(["room-9"]);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("disables the button when the cart is full", () => {
        storeCart({
            ...STAY,
            roomIds: Array.from(
                { length: RESERVATION_HOLD.maxRooms },
                (_, index) => `other-${index}`,
            ),
        });

        renderPanel();

        const button = screen.getByRole("button", { name: "Reservar" });
        expect(button).toBeDisabled();
        expect(button).toHaveAccessibleDescription(CART_FULL_MESSAGE);
    });

    it("warns when the browser refuses to store the cart", async () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("QuotaExceededError");
        });
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Reservar" }));

        expect(toast.error).toHaveBeenCalled();
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
});
