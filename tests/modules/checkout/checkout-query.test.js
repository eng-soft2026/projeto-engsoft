import { describe, expect, it } from "vitest";
import {
    buildCartCheckoutHref,
    buildCheckoutHref,
    parseCheckoutQuery,
} from "../../../src/modules/checkout/checkout-query.js";

const UNIT_ID = "0b6f1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const ROOM_A = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const ROOM_B = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a";

const CART = Object.freeze({
    unitId: UNIT_ID,
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    roomIds: [ROOM_A, ROOM_B],
});

describe("checkout query", () => {
    it("parses the stay and the rooms of the URL", () => {
        expect(
            parseCheckoutQuery({
                unitId: UNIT_ID,
                checkIn: "2027-03-10",
                checkOut: "2027-03-12",
                roomIds: `${ROOM_A},${ROOM_B},${ROOM_A}`,
            }),
        ).toEqual(CART);
    });

    it("takes the first value of a repeated parameter", () => {
        expect(
            parseCheckoutQuery({
                unitId: [UNIT_ID, "other"],
                checkIn: ["2027-03-10"],
                checkOut: "2027-03-12",
                roomIds: [ROOM_A],
            }),
        ).toEqual({ ...CART, roomIds: [ROOM_A] });
    });

    it.each([
        ["no parameters", undefined],
        ["a missing unit", { ...CART, unitId: undefined }],
        ["an invalid unit", { ...CART, unitId: "unit-1" }],
        ["missing rooms", { ...CART, roomIds: undefined }],
        ["an invalid room", { ...CART, roomIds: "room-1" }],
        ["an empty room list", { ...CART, roomIds: "," }],
        ["check-out before check-in", { ...CART, checkOut: "2027-03-09" }],
    ])("rejects %s", (_, searchParams) => {
        expect(parseCheckoutQuery(searchParams)).toBeNull();
    });

    it("builds the checkout URL of a stay", () => {
        const href = buildCheckoutHref(CART);

        expect(href.startsWith("/checkout?")).toBe(true);
        const params = Object.fromEntries(
            new URLSearchParams(href.split("?")[1]),
        );
        expect(parseCheckoutQuery(params)).toEqual(CART);
    });

    it("builds the URL of a valid cart and refuses an invalid one", () => {
        expect(buildCartCheckoutHref(null)).toBeNull();
        expect(buildCartCheckoutHref(CART)).toBe(buildCheckoutHref(CART));
        expect(
            buildCartCheckoutHref({ ...CART, roomIds: ["room-1"] }),
        ).toBeNull();
    });
});
