import { describe, expect, it } from "vitest";
import {
    addFavoriteHotelSchema,
    addFavoriteRoomSchema,
    createFavoriteListSchema,
    favoriteItemParamsSchema,
} from "../../src/schemas/favorite-schemas.js";
import { buildFavoriteListInput } from "../helpers/factories/favorite-factory.js";

const ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

describe("createFavoriteListSchema", () => {
    it("accepts the name, trimmed", () => {
        const result = createFavoriteListSchema.parse(
            buildFavoriteListInput({ name: "  Praias  " }),
        );

        expect(result).toEqual({ name: "Praias" });
    });

    it("accepts a name of 100 characters", () => {
        const name = "a".repeat(100);

        expect(createFavoriteListSchema.parse({ name })).toEqual({ name });
    });

    it.each([
        ["no name", {}],
        ["a blank name", { name: "   " }],
        ["a name over 100 characters", { name: "a".repeat(101) }],
        ["another key", { name: "Praias", userId: ID }],
    ])("refuses %s", (_, input) => {
        expect(createFavoriteListSchema.safeParse(input).success).toBe(false);
    });
});

describe("addFavoriteHotelSchema", () => {
    it("accepts a hotel id", () => {
        expect(addFavoriteHotelSchema.parse({ hotelId: ID })).toEqual({
            hotelId: ID,
        });
    });

    it.each([
        ["no hotel id", {}],
        ["a hotel id that is not a UUID", { hotelId: "hotel-1" }],
        ["another key", { hotelId: ID, roomId: ID }],
    ])("refuses %s", (_, input) => {
        expect(addFavoriteHotelSchema.safeParse(input).success).toBe(false);
    });
});

describe("addFavoriteRoomSchema", () => {
    it("accepts a room id", () => {
        expect(addFavoriteRoomSchema.parse({ roomId: ID })).toEqual({
            roomId: ID,
        });
    });

    it.each([
        ["no room id", {}],
        ["a room id that is not a UUID", { roomId: "room-1" }],
        ["another key", { roomId: ID, hotelId: ID }],
    ])("refuses %s", (_, input) => {
        expect(addFavoriteRoomSchema.safeParse(input).success).toBe(false);
    });
});

describe("favoriteItemParamsSchema", () => {
    it("requires UUIDs for the list and the item", () => {
        expect(
            favoriteItemParamsSchema.safeParse({ id: ID, itemId: "item-1" })
                .success,
        ).toBe(false);
        expect(favoriteItemParamsSchema.parse({ id: ID, itemId: ID })).toEqual({
            id: ID,
            itemId: ID,
        });
    });
});
