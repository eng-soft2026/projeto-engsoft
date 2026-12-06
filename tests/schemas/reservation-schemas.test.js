import { describe, expect, it } from "vitest";
import {
    cancelReservationRoomSchema,
    changeReservationSchema,
    createReservationSchema,
    customerReservationListQuerySchema,
    hotelReservationListQuerySchema,
    reservationParamsSchema,
} from "../../src/schemas/reservation-schemas.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import {
    buildCancelReservationRoomInput,
    buildReservationInput,
} from "../helpers/factories/reservation-factory.js";

describe("createReservationSchema", () => {
    it("accepts a hold and its guests", () => {
        const input = buildReservationInput();

        expect(createReservationSchema.parse(input)).toEqual(input);
    });

    it("refuses an invalid hold id", () => {
        const result = createReservationSchema.safeParse(
            buildReservationInput({ holdId: "not-a-uuid" }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["holdId"]);
    });

    it("refuses a reservation without guests (RN013)", () => {
        const result = createReservationSchema.safeParse(
            buildReservationInput({ guests: [] }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["guests"]);
    });

    it("ignores room ids and dates sent in the body", () => {
        const parsed = createReservationSchema.parse({
            ...buildReservationInput(),
            roomIds: ["x"],
            checkIn: "2026-12-10",
        });

        expect(parsed).not.toHaveProperty("roomIds");
        expect(parsed).not.toHaveProperty("checkIn");
    });
});

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

describe("reservationParamsSchema", () => {
    it("refuses an id that is not a UUID", () => {
        expect(reservationParamsSchema.safeParse({ id: "abc" }).success).toBe(
            false,
        );
    });
});

describe("customerReservationListQuerySchema", () => {
    it("applies the default page and accepts a status filter", () => {
        expect(
            customerReservationListQuerySchema.parse({ status: "CONFIRMED" }),
        ).toEqual({ page: 1, pageSize: 20, status: "CONFIRMED" });
    });

    it("refuses an unknown status", () => {
        const result = customerReservationListQuerySchema.safeParse({
            status: "PAID",
        });

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["status"]);
    });

    it("accepts a reservation tab", () => {
        expect(
            customerReservationListQuerySchema.parse({ tab: "cancelled" }),
        ).toEqual({ page: 1, pageSize: 20, tab: "cancelled" });
    });

    it("refuses an unknown tab", () => {
        const result = customerReservationListQuerySchema.safeParse({
            tab: "all",
        });

        expect(result.success).toBe(false);
        expect(result.error.issues[0]).toMatchObject({
            path: ["tab"],
            message: "Aba de reservas inválida.",
        });
    });
});

describe("hotelReservationListQuerySchema", () => {
    it("accepts unit, period and status filters", () => {
        expect(
            hotelReservationListQuerySchema.parse({
                page: "2",
                pageSize: "10",
                unitId: UNIT_ID,
                from: "2026-12-01",
                to: "2026-12-31",
                status: "PENDING_PAYMENT",
            }),
        ).toEqual({
            page: 2,
            pageSize: 10,
            unitId: UNIT_ID,
            from: "2026-12-01",
            to: "2026-12-31",
            status: "PENDING_PAYMENT",
        });
    });

    it("refuses a period with only one bound", () => {
        const result = hotelReservationListQuerySchema.safeParse({
            from: "2026-12-01",
        });

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["to"]);
    });

    it("refuses a period that ends before it starts", () => {
        const result = hotelReservationListQuerySchema.safeParse({
            from: "2026-12-10",
            to: "2026-12-10",
        });

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["to"]);
    });

    it("refuses an invalid date and unit id", () => {
        const result = hotelReservationListQuerySchema.safeParse({
            unitId: "x",
            from: "2026-02-30",
            to: "2026-03-01",
        });

        expect(result.success).toBe(false);
        expect(result.error.issues.map(({ path }) => path[0])).toEqual(
            expect.arrayContaining(["unitId", "from"]),
        );
    });
});

describe("cancelReservationRoomSchema", () => {
    it("accepts a reserved room and a trimmed reason", () => {
        const input = buildCancelReservationRoomInput({
            reason: "  Mudança de planos  ",
        });

        const result = cancelReservationRoomSchema.parse(input);

        expect(result).toEqual({
            reservationRoomId: input.reservationRoomId,
            reason: "Mudança de planos",
        });
    });

    it.each([
        ["reservationRoomId", { reservationRoomId: "not-a-uuid" }],
        ["reason", { reason: "   " }],
        ["reason", { reason: "a".repeat(1001) }],
        ["reason", { reason: undefined }],
    ])("refuses an invalid %s", (field, overrides) => {
        const result = cancelReservationRoomSchema.safeParse(
            buildCancelReservationRoomInput(overrides),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual([field]);
    });
});

describe("changeReservationSchema", () => {
    const ROOM_ID = "11111111-1111-4111-8111-111111111111";

    function buildStayChange(overrides = {}) {
        return {
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            roomIds: [ROOM_ID],
            guests: [buildGuest({ roomId: ROOM_ID })],
            ...overrides,
        };
    }

    it("accepts a stay change with dates, rooms and guests (RF062)", () => {
        const input = buildStayChange();

        expect(changeReservationSchema.parse(input)).toEqual(input);
    });

    it("accepts a guests-only change (RF063)", () => {
        const input = { guests: [buildGuest({ roomId: ROOM_ID })] };

        expect(changeReservationSchema.parse(input)).toEqual(input);
    });

    it("requires the guests", () => {
        const result = changeReservationSchema.safeParse(
            buildStayChange({ guests: undefined }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["guests"]);
    });

    it("requires dates and rooms together", () => {
        const result = changeReservationSchema.safeParse(
            buildStayChange({ roomIds: undefined }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues.map(({ path }) => path)).toEqual([
            ["roomIds"],
        ]);
    });

    it("refuses a check-out on or before the check-in", () => {
        const result = changeReservationSchema.safeParse(
            buildStayChange({ checkOut: "2026-12-10" }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["checkOut"]);
    });

    it("refuses an invalid date", () => {
        const result = changeReservationSchema.safeParse(
            buildStayChange({ checkIn: "2026-02-30" }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["checkIn"]);
    });
});
