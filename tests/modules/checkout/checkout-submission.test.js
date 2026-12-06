import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { submitCheckout } from "../../../src/modules/checkout/checkout-submission.js";

const INPUT = Object.freeze({
    roomIds: ["room-a", "room-b"],
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    guests: [{ roomId: "room-a", fullName: "Maria Silva" }],
});

const HOLD = Object.freeze({ holdId: "hold-1" });
const RESERVATION = Object.freeze({ id: "reservation-1", code: "ABC123" });

function buildFetch(reservationResult) {
    return vi.fn(async (path, options) => {
        if (path === "/api/reservation-holds") {
            return HOLD;
        }
        if (path === "/api/reservations") {
            if (reservationResult instanceof Error) {
                throw reservationResult;
            }
            return reservationResult;
        }
        if (options.method === "DELETE") {
            throw new ApiError({
                code: ERROR_CODES.HOLD_NOT_FOUND,
                status: 404,
            });
        }
        throw new Error(`Unexpected call to ${path}`);
    });
}

describe("submitCheckout", () => {
    it("creates the hold and then the reservation with the guests", async () => {
        const fetchApi = buildFetch(RESERVATION);

        await expect(submitCheckout(INPUT, fetchApi)).resolves.toBe(
            RESERVATION,
        );
        expect(fetchApi.mock.calls).toEqual([
            [
                "/api/reservation-holds",
                {
                    method: "POST",
                    body: {
                        roomIds: INPUT.roomIds,
                        checkIn: INPUT.checkIn,
                        checkOut: INPUT.checkOut,
                    },
                },
            ],
            [
                "/api/reservations",
                {
                    method: "POST",
                    body: { holdId: "hold-1", guests: INPUT.guests },
                },
            ],
        ]);
    });

    it("does not create the reservation when the hold is refused", async () => {
        const error = new ApiError({
            code: ERROR_CODES.ROOM_NOT_AVAILABLE,
            status: 409,
        });
        const fetchApi = vi.fn().mockRejectedValue(error);

        await expect(submitCheckout(INPUT, fetchApi)).rejects.toBe(error);
        expect(fetchApi).toHaveBeenCalledTimes(1);
    });

    it("releases the hold when the reservation is refused", async () => {
        const error = new ApiError({
            code: ERROR_CODES.INVALID_GUEST_DATA,
            status: 400,
        });
        const fetchApi = buildFetch(error);

        await expect(submitCheckout(INPUT, fetchApi)).rejects.toBe(error);
        expect(fetchApi).toHaveBeenLastCalledWith(
            "/api/reservation-holds/hold-1",
            { method: "DELETE" },
        );
    });

    it.each([
        [
            "a server error",
            new ApiError({ code: "INTERNAL_ERROR", status: 500 }),
        ],
        ["a network error", new ApiError({ code: "NETWORK_ERROR", status: 0 })],
        ["an unknown error", new Error("boom")],
    ])("keeps the hold after %s", async (_, error) => {
        const fetchApi = buildFetch(error);

        await expect(submitCheckout(INPUT, fetchApi)).rejects.toBe(error);
        expect(fetchApi).toHaveBeenCalledTimes(2);
    });
});
