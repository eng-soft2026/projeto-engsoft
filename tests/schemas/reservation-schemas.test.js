import { describe, expect, it } from "vitest";
import { createReservationSchema } from "../../src/schemas/reservation-schemas.js";
import { buildReservationInput } from "../helpers/factories/reservation-factory.js";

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
