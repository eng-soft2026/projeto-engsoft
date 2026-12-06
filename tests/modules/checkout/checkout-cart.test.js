import { describe, expect, it } from "vitest";
import { RESERVATION_HOLD } from "../../../src/constants/reservation-hold.js";
import {
    addRoomToCart,
    countCartRooms,
    isCartFull,
    isRoomInCart,
    parseStoredCart,
    removeRoomFromCart,
    requiresCartReplacement,
    serializeCart,
} from "../../../src/modules/checkout/checkout-cart.js";

const STAY = Object.freeze({
    unitId: "unit-1",
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
});

function buildItem(roomId, overrides = {}) {
    return { ...STAY, roomId, ...overrides };
}

describe("checkout cart", () => {
    it("starts a cart with the first room", () => {
        const cart = addRoomToCart(null, buildItem("room-1"));

        expect(cart).toEqual({ ...STAY, roomIds: ["room-1"] });
        expect(isRoomInCart(cart, buildItem("room-1"))).toBe(true);
        expect(countCartRooms(cart)).toBe(1);
    });

    it("adds rooms of the same stay without duplicates", () => {
        const cart = [buildItem("room-1"), buildItem("room-2")].reduce(
            addRoomToCart,
            null,
        );

        expect(cart.roomIds).toEqual(["room-1", "room-2"]);
        expect(addRoomToCart(cart, buildItem("room-1"))).toBe(cart);
    });

    it("does not treat a room of another stay as in the cart", () => {
        const cart = addRoomToCart(null, buildItem("room-1"));
        const otherDates = buildItem("room-1", { checkOut: "2027-03-13" });

        expect(isRoomInCart(cart, otherDates)).toBe(false);
        expect(isRoomInCart(null, buildItem("room-1"))).toBe(false);
    });

    it("replaces the cart for another unit or other dates", () => {
        const cart = addRoomToCart(null, buildItem("room-1"));
        const otherUnit = buildItem("room-9", { unitId: "unit-2" });

        expect(requiresCartReplacement(cart, otherUnit)).toBe(true);
        expect(requiresCartReplacement(cart, buildItem("room-2"))).toBe(false);
        expect(requiresCartReplacement(null, otherUnit)).toBe(false);
        expect(addRoomToCart(cart, otherUnit)).toEqual({
            unitId: "unit-2",
            checkIn: STAY.checkIn,
            checkOut: STAY.checkOut,
            roomIds: ["room-9"],
        });
    });

    it("refuses rooms beyond the hold limit", () => {
        const roomIds = Array.from(
            { length: RESERVATION_HOLD.maxRooms },
            (_, index) => `room-${index}`,
        );
        const cart = { ...STAY, roomIds };

        expect(isCartFull(cart, buildItem("room-extra"))).toBe(true);
        expect(addRoomToCart(cart, buildItem("room-extra"))).toBe(cart);
        expect(
            isCartFull(cart, buildItem("room-extra", { unitId: "unit-2" })),
        ).toBe(false);
    });

    it("removes rooms and empties the cart after the last one", () => {
        const cart = { ...STAY, roomIds: ["room-1", "room-2"] };

        expect(removeRoomFromCart(cart, "room-1").roomIds).toEqual(["room-2"]);
        expect(
            removeRoomFromCart({ ...STAY, roomIds: ["room-1"] }, "room-1"),
        ).toBeNull();
        expect(removeRoomFromCart(null, "room-1")).toBeNull();
    });

    it("round-trips the stored value and ignores invalid data", () => {
        const cart = { ...STAY, roomIds: ["room-1"] };

        expect(parseStoredCart(serializeCart(cart))).toEqual(cart);
        expect(parseStoredCart(null)).toBeNull();
        expect(parseStoredCart("{not json")).toBeNull();
        expect(
            parseStoredCart(JSON.stringify({ ...cart, roomIds: [] })),
        ).toBeNull();
        expect(
            parseStoredCart(JSON.stringify({ ...cart, checkIn: "10/03/2027" })),
        ).toBeNull();
    });
});
