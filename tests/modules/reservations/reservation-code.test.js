import { describe, expect, it } from "vitest";
import { RESERVATION } from "../../../src/constants/reservation.js";
import { generateReservationCode } from "../../../src/modules/reservations/reservation-code.js";

describe("generateReservationCode", () => {
    it("builds a code of the configured length from the unambiguous alphabet", () => {
        const code = generateReservationCode();

        expect(code).toHaveLength(RESERVATION.codeLength);
        expect(code).toMatch(/^[A-HJ-NP-Z2-9]+$/);
    });

    it("picks each character with the given index source", () => {
        expect(generateReservationCode(() => 0)).toBe("AAAAAAAA");
    });
});
