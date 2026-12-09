import { describe, expect, it } from "vitest";
import {
    formatCartRoomLabel,
    UNKNOWN_ROOM_LABEL,
} from "../../../src/modules/checkout/checkout-messages.js";
import {
    presentCheckout,
    presentCheckoutError,
    selectCartRooms,
} from "../../../src/modules/checkout/checkout-presenter.js";

const STAY = Object.freeze({ checkIn: "2027-03-10", checkOut: "2027-03-12" });

const UNIT = Object.freeze({
    id: "unit-1",
    name: "Unidade Centro",
    checkInTime: "14:00",
    checkOutTime: "12:00",
    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
});

function buildRoom(id, number, overrides = {}) {
    return {
        id,
        number,
        floor: 1,
        isAccessible: false,
        roomType: { id: `type-${id}`, name: "Standard", maxGuests: 2 },
        ...overrides,
    };
}

const ROOM_A = buildRoom("room-a", "101");
const ROOM_B = buildRoom("room-b", "102", {
    roomType: { id: "type-b", name: "Luxo", maxGuests: 3 },
});

function buildRoomQuote(roomId, overrides = {}) {
    return {
        roomId,
        nights: [
            { stayDate: "2027-03-10", appliedPrice: "250.00" },
            { stayDate: "2027-03-11", appliedPrice: "300.00" },
        ],
        subtotalAmount: "550.00",
        discountAmount: "0.00",
        serviceFee: "55.00",
        totalPrice: "605.00",
        ...overrides,
    };
}

describe("checkout presenter", () => {
    it("splits the cart rooms into bookable and unavailable ones", () => {
        const result = selectCartRooms(["room-b", "room-a", "room-x"], {
            availableRooms: [ROOM_A],
            unitRooms: [ROOM_A, ROOM_B],
        });

        expect(result.bookableRooms).toEqual([ROOM_A]);
        expect(result.cartRooms).toEqual([
            {
                id: "room-b",
                number: "102",
                roomTypeName: "Luxo",
                isAvailable: false,
            },
            {
                id: "room-a",
                number: "101",
                roomTypeName: "Standard",
                isAvailable: true,
            },
            {
                id: "room-x",
                number: null,
                roomTypeName: null,
                isAvailable: false,
            },
        ]);
    });

    it("presents the server quote per room and in total", () => {
        const { cartRooms, bookableRooms } = selectCartRooms(
            ["room-a", "room-b"],
            { availableRooms: [ROOM_A, ROOM_B], unitRooms: [] },
        );
        const checkout = presentCheckout({
            stay: STAY,
            unit: UNIT,
            cartRooms,
            bookableRooms,
            quote: {
                ...STAY,
                nightCount: 2,
                rooms: [
                    buildRoomQuote("room-a"),
                    buildRoomQuote("room-b", {
                        discountAmount: "10.00",
                        promotion: {
                            id: "promotion-1",
                            name: "Verão",
                            discountType: "FIXED_AMOUNT",
                            discountValue: "5.00",
                        },
                    }),
                ],
                totals: {
                    subtotalAmount: "1100.00",
                    discountAmount: "10.00",
                    grossAmount: "1090.00",
                    serviceFee: "109.00",
                    platformCommission: "109.00",
                    totalAmount: "1199.00",
                },
            },
        });

        expect(checkout.error).toBeNull();
        expect(checkout.unit).toEqual({
            id: "unit-1",
            name: "Unidade Centro",
            hotelName: "Pousada Serra Azul",
            checkInTime: "14:00",
            checkOutTime: "12:00",
        });
        expect(checkout.nightCount).toBe(2);
        expect(checkout.hasUnavailableRooms).toBe(false);
        expect(checkout.rooms[0]).toEqual({
            id: "room-a",
            number: "101",
            floor: 1,
            roomTypeName: "Standard",
            maxGuests: 2,
            nightGroups: [
                { price: "250.00", nightCount: 1, amount: "250.00" },
                { price: "300.00", nightCount: 1, amount: "300.00" },
            ],
            subtotalAmount: "550.00",
            discountAmount: null,
            promotionName: null,
            serviceFee: "55.00",
            totalPrice: "605.00",
        });
        expect(checkout.rooms[1].discountAmount).toBe("10.00");
        expect(checkout.rooms[1].promotionName).toBe("Verão");
        expect(checkout.totals).toEqual({
            subtotalAmount: "1100.00",
            discountAmount: "10.00",
            serviceFee: "109.00",
            totalAmount: "1199.00",
        });
    });

    it("has no totals when no room of the cart can be booked", () => {
        const checkout = presentCheckout({
            stay: STAY,
            unit: UNIT,
            cartRooms: [
                {
                    id: "room-a",
                    number: "101",
                    roomTypeName: "Standard",
                    isAvailable: false,
                },
            ],
            bookableRooms: [],
            quote: null,
        });

        expect(checkout.hasUnavailableRooms).toBe(true);
        expect(checkout.rooms).toEqual([]);
        expect(checkout.nightCount).toBeNull();
        expect(checkout.totals).toBeNull();
    });

    it("presents an error", () => {
        expect(presentCheckoutError("Falhou.")).toEqual({ error: "Falhou." });
    });

    it("labels a cart room", () => {
        expect(
            formatCartRoomLabel({ number: "101", roomTypeName: "Standard" }),
        ).toBe("Quarto 101 · Standard");
        expect(formatCartRoomLabel({ number: null })).toBe(UNKNOWN_ROOM_LABEL);
    });
});
