import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    CHECKOUT_CART_STORAGE_KEY,
    parseStoredCart,
} from "../../../src/modules/checkout/checkout-cart.js";
import {
    EMPTY_CART_MESSAGE,
    INVALID_CART_MESSAGE,
    UNAVAILABLE_ROOMS_MESSAGE,
    UNAVAILABLE_UNIT_MESSAGE,
} from "../../../src/modules/checkout/checkout-messages.js";
import { buildCheckoutHref } from "../../../src/modules/checkout/checkout-query.js";
import { CheckoutView } from "../../../src/modules/checkout/components/checkout-view.jsx";
import { generateCpf } from "../../helpers/factories/user-factory.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { apiFetch, router } = vi.hoisted(() => ({
    apiFetch: vi.fn(),
    router: { replace: vi.fn(), refresh: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch,
}));

const UNIT_ID = "0b6f1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const ROOM_A = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const ROOM_B = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a";

const CART = Object.freeze({
    unitId: UNIT_ID,
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    roomIds: [ROOM_A, ROOM_B],
});
const CURRENT_HREF = buildCheckoutHref(CART);

function buildRoom(id, number, maxGuests, roomTypeName) {
    return {
        id,
        number,
        floor: 1,
        roomTypeName,
        maxGuests,
        nightGroups: [{ price: "250.00", nightCount: 2, amount: "500.00" }],
        subtotalAmount: "500.00",
        discountAmount: null,
        promotionName: null,
        serviceFee: "50.00",
        totalPrice: "550.00",
    };
}

const CHECKOUT = Object.freeze({
    error: null,
    unit: {
        id: UNIT_ID,
        name: "Unidade Centro",
        hotelName: "Pousada Serra Azul",
        checkInTime: "14:00",
        checkOutTime: "12:00",
    },
    checkIn: CART.checkIn,
    checkOut: CART.checkOut,
    nightCount: 2,
    cartRooms: [
        {
            id: ROOM_A,
            number: "101",
            roomTypeName: "Standard",
            isAvailable: true,
        },
        { id: ROOM_B, number: "102", roomTypeName: "Luxo", isAvailable: true },
    ],
    hasUnavailableRooms: false,
    rooms: [
        buildRoom(ROOM_A, "101", 1, "Standard"),
        {
            ...buildRoom(ROOM_B, "102", 2, "Luxo"),
            discountAmount: "20.00",
            promotionName: "Verão",
            totalPrice: "528.00",
        },
    ],
    totals: {
        subtotalAmount: "1000.00",
        discountAmount: "20.00",
        serviceFee: "98.00",
        totalAmount: "1078.00",
    },
});

const RESERVATION = Object.freeze({
    id: "reservation-1",
    code: "RSV-0001",
    status: "PENDING_PAYMENT",
    checkIn: CART.checkIn,
    checkOut: CART.checkOut,
    totals: { totalAmount: "1078.00" },
    rooms: [
        {
            id: "item-1",
            roomNumber: "101",
            roomTypeName: "Standard",
            totalPrice: "550.00",
        },
        {
            id: "item-2",
            roomNumber: "102",
            roomTypeName: "Luxo",
            totalPrice: "528.00",
        },
    ],
});

function storeCart(cart) {
    window.localStorage.setItem(
        CHECKOUT_CART_STORAGE_KEY,
        JSON.stringify(cart),
    );
}

function readStoredCart() {
    return parseStoredCart(
        window.localStorage.getItem(CHECKOUT_CART_STORAGE_KEY),
    );
}

function renderView(props = {}) {
    return renderWithUser(
        <CheckoutView
            currentHref={CURRENT_HREF}
            checkout={CHECKOUT}
            {...props}
        />,
    );
}

async function fillGuest(user, index, { fullName, cpf, birthDate }) {
    await user.type(
        screen.getAllByLabelText(/^Nome completo/)[index],
        fullName,
    );
    await user.type(screen.getAllByLabelText(/^CPF/)[index], cpf);
    fireEvent.change(screen.getAllByLabelText(/^Data de nascimento/)[index], {
        target: { value: birthDate },
    });
}

async function fillAllGuests(user) {
    const guests = [
        {
            fullName: "Maria Silva",
            cpf: generateCpf(),
            birthDate: "1990-05-20",
        },
        { fullName: "João Souza", cpf: generateCpf(), birthDate: "1985-01-10" },
    ];
    await fillGuest(user, 0, guests[0]);
    await fillGuest(user, 1, guests[1]);
    return guests;
}

describe("CheckoutView", () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.clearAllMocks();
    });

    it("shows an empty cart", () => {
        renderView({ currentHref: null, checkout: null });

        expect(screen.getByText(EMPTY_CART_MESSAGE)).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Buscar quartos" }),
        ).toHaveAttribute("href", "/search");
        expect(router.replace).not.toHaveBeenCalled();
    });

    it("offers to clear a cart it cannot read", async () => {
        storeCart({ ...CART, roomIds: ["room-1"] });
        const { user } = renderView({ currentHref: null, checkout: null });

        expect(screen.getByText(INVALID_CART_MESSAGE)).toBeInTheDocument();
        await user.click(
            screen.getByRole("button", { name: "Esvaziar carrinho" }),
        );

        expect(readStoredCart()).toBeNull();
        expect(screen.getByText(EMPTY_CART_MESSAGE)).toBeInTheDocument();
    });

    it("moves to the URL of the cart when the page shows another stay", async () => {
        storeCart(CART);
        renderView({ currentHref: null, checkout: null });

        expect(screen.getByRole("status")).toHaveTextContent(
            "Carregando o carrinho",
        );
        await waitFor(() =>
            expect(router.replace).toHaveBeenCalledWith(CURRENT_HREF),
        );
    });

    it("renders the price summary from the server values", () => {
        storeCart(CART);
        renderView();

        expect(
            screen.getByRole("heading", {
                name: "Pousada Serra Azul · Unidade Centro",
            }),
        ).toBeInTheDocument();
        const summary = screen.getByRole("region", {
            name: "Resumo de 2 noites",
        });
        expect(within(summary).getByText("Total")).toBeInTheDocument();
        expect(within(summary).getByText("R$ 1.078,00")).toBeInTheDocument();
        expect(within(summary).getByText("R$ 1.000,00")).toBeInTheDocument();
        expect(within(summary).getByText("R$ 98,00")).toBeInTheDocument();
        expect(within(summary).getAllByText("- R$ 20,00")).toHaveLength(2);
        expect(
            within(summary).getByText("Desconto (Verão)"),
        ).toBeInTheDocument();
        expect(within(summary).getByText("Desconto")).toBeInTheDocument();
        expect(within(summary).getByText("R$ 528,00")).toBeInTheDocument();
        expect(router.replace).not.toHaveBeenCalled();
    });

    it("blocks the booking and lets the customer remove unavailable rooms", async () => {
        storeCart(CART);
        const { user } = renderView({
            checkout: {
                ...CHECKOUT,
                hasUnavailableRooms: true,
                cartRooms: [
                    CHECKOUT.cartRooms[0],
                    {
                        id: ROOM_B,
                        number: null,
                        roomTypeName: null,
                        isAvailable: false,
                    },
                ],
            },
        });

        expect(screen.getByText(UNAVAILABLE_ROOMS_MESSAGE)).toBeInTheDocument();
        expect(screen.getByText("Indisponível")).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Confirmar reserva" }),
        ).not.toBeInTheDocument();

        await user.click(
            screen.getByRole("button", {
                name: "Remover Quarto indisponível do carrinho",
            }),
        );

        expect(readStoredCart().roomIds).toEqual([ROOM_A]);
    });

    it("shows a checkout error and clears the cart on request", async () => {
        storeCart(CART);
        const { user } = renderView({
            checkout: { error: UNAVAILABLE_UNIT_MESSAGE },
        });

        expect(screen.getByText(UNAVAILABLE_UNIT_MESSAGE)).toBeInTheDocument();
        await user.click(
            screen.getByRole("button", { name: "Esvaziar carrinho" }),
        );

        expect(readStoredCart()).toBeNull();
    });

    it("limits the guests to the room capacity", async () => {
        storeCart(CART);
        const { user } = renderView();

        expect(
            screen.getByRole("button", {
                name: "Adicionar hóspede ao quarto 101",
            }),
        ).toBeDisabled();
        const addToB = screen.getByRole("button", {
            name: "Adicionar hóspede ao quarto 102",
        });
        await user.click(addToB);

        expect(screen.getAllByLabelText(/^Nome completo/)).toHaveLength(3);
        expect(addToB).toBeDisabled();

        await user.click(
            screen.getAllByRole("button", { name: "Remover hóspede 2" })[0],
        );

        expect(screen.getAllByLabelText(/^Nome completo/)).toHaveLength(2);
    });

    it("refuses an invalid CPF without calling the API", async () => {
        storeCart(CART);
        const { user } = renderView();
        await fillGuest(user, 0, {
            fullName: "Maria Silva",
            cpf: "111.111.111-11",
            birthDate: "1990-05-20",
        });
        await fillGuest(user, 1, {
            fullName: "João Souza",
            cpf: generateCpf(),
            birthDate: "1985-01-10",
        });

        await user.click(
            screen.getByRole("button", { name: "Confirmar reserva" }),
        );

        expect(await screen.findByText("CPF inválido.")).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("creates the hold and the reservation with each guest linked to a room", async () => {
        storeCart(CART);
        apiFetch.mockImplementation(async (path) =>
            path === "/api/reservation-holds"
                ? { holdId: "hold-1" }
                : RESERVATION,
        );
        const { user } = renderView();
        const guests = await fillAllGuests(user);

        await user.click(
            screen.getByRole("button", { name: "Confirmar reserva" }),
        );

        expect(await screen.findByText("Reserva RSV-0001")).toBeInTheDocument();
        expect(apiFetch).toHaveBeenCalledWith("/api/reservation-holds", {
            method: "POST",
            body: {
                roomIds: [ROOM_A, ROOM_B],
                checkIn: CART.checkIn,
                checkOut: CART.checkOut,
            },
        });
        expect(apiFetch).toHaveBeenCalledWith("/api/reservations", {
            method: "POST",
            body: {
                holdId: "hold-1",
                guests: [
                    { roomId: ROOM_A, ...guests[0] },
                    { roomId: ROOM_B, ...guests[1] },
                ],
            },
        });
        expect(screen.getByText("R$ 1.078,00")).toBeInTheDocument();
        expect(readStoredCart()).toBeNull();
        expect(toast.success).toHaveBeenCalled();
    });

    it("returns to the cart with a notice when a room is no longer available", async () => {
        storeCart(CART);
        apiFetch.mockRejectedValue(
            new ApiError({
                code: ERROR_CODES.ROOM_NOT_AVAILABLE,
                message: "Quarto indisponível.",
                status: 409,
            }),
        );
        const { user } = renderView();
        await fillAllGuests(user);

        await user.click(
            screen.getByRole("button", { name: "Confirmar reserva" }),
        );

        expect(
            await screen.findByText(UNAVAILABLE_ROOMS_MESSAGE),
        ).toBeInTheDocument();
        expect(router.refresh).toHaveBeenCalled();
        expect(readStoredCart()).toEqual(CART);
    });

    it("keeps the cart and shows the error of another failure", async () => {
        storeCart(CART);
        apiFetch.mockRejectedValue(
            new ApiError({
                code: ERROR_CODES.HOLD_EXPIRED,
                message: "Pré-reserva expirada.",
                status: 409,
            }),
        );
        const { user } = renderView();
        await fillAllGuests(user);

        await user.click(
            screen.getByRole("button", { name: "Confirmar reserva" }),
        );

        expect(
            await screen.findByText("Pré-reserva expirada."),
        ).toBeInTheDocument();
        expect(router.refresh).not.toHaveBeenCalled();
        expect(
            screen.queryByText(UNAVAILABLE_ROOMS_MESSAGE),
        ).not.toBeInTheDocument();
    });
});
