import { describe, expect, it } from "vitest";
import {
    createReservationHoldSchema,
    reservationHoldParamsSchema,
} from "../../src/schemas/reservation-hold-schemas.js";

const ROOM_ID = "11111111-1111-4111-8111-111111111111";

function buildInput(overrides = {}) {
    return {
        roomIds: [ROOM_ID],
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        ...overrides,
    };
}

describe("createReservationHoldSchema", () => {
    it("accepts rooms and a stay", () => {
        expect(createReservationHoldSchema.parse(buildInput())).toEqual(
            buildInput(),
        );
    });

    it.each([
        ["no room", { roomIds: [] }],
        ["too many rooms", { roomIds: Array(21).fill(ROOM_ID) }],
        ["an invalid room id", { roomIds: ["room-1"] }],
        ["an invalid date", { checkIn: "2026-02-30" }],
        ["check-out before check-in", { checkOut: "2026-12-09" }],
        ["check-out equal to check-in", { checkOut: "2026-12-10" }],
        ["more than 365 nights", { checkOut: "2027-12-11" }],
    ])("refuses %s", (name, overrides) => {
        expect(
            createReservationHoldSchema.safeParse(buildInput(overrides))
                .success,
        ).toBe(false);
    });

    it("accepts exactly 365 nights", () => {
        expect(
            createReservationHoldSchema.safeParse(
                buildInput({ checkOut: "2027-12-10" }),
            ).success,
        ).toBe(true);
    });
});

describe("reservationHoldParamsSchema", () => {
    it("requires a UUID", () => {
        expect(reservationHoldParamsSchema.safeParse({ id: "x" }).success).toBe(
            false,
        );
        expect(
            reservationHoldParamsSchema.safeParse({ id: ROOM_ID }).success,
        ).toBe(true);
    });
});
