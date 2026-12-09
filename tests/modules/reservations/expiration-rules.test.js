import { describe, expect, it } from "vitest";
import { isPaymentOverdue } from "../../../src/modules/reservations/expiration-rules.js";

const NOW = new Date("2026-12-09T12:00:00.000Z");

function buildReservation(overrides = {}) {
    return {
        status: "PENDING_PAYMENT",
        holdExpiresAt: NOW,
        rooms: [{ status: "PENDING_PAYMENT" }],
        ...overrides,
    };
}

describe("isPaymentOverdue", () => {
    it.each([
        ["a pending reservation", {}],
        [
            "a pending reservation changed before (old rooms cancelled)",
            {
                rooms: [{ status: "CANCELLED" }, { status: "PENDING_PAYMENT" }],
            },
        ],
        [
            "a partially cancelled reservation never paid",
            {
                status: "PARTIALLY_CANCELLED",
                rooms: [{ status: "CANCELLED" }, { status: "PENDING_PAYMENT" }],
            },
        ],
    ])("is true for %s at the deadline", (_label, overrides) => {
        expect(isPaymentOverdue(buildReservation(overrides), NOW)).toBe(true);
    });

    it.each([
        [
            "the deadline has not passed",
            { holdExpiresAt: new Date(NOW.getTime() + 1) },
        ],
        ["there is no deadline", { holdExpiresAt: null }],
        [
            "the reservation is confirmed",
            { status: "CONFIRMED", rooms: [{ status: "CONFIRMED" }] },
        ],
        ["the reservation is cancelled", { status: "CANCELLED" }],
        [
            "the remaining rooms are paid",
            {
                status: "PARTIALLY_CANCELLED",
                rooms: [{ status: "CANCELLED" }, { status: "CONFIRMED" }],
            },
        ],
        [
            "some room is paid",
            {
                status: "PARTIALLY_CANCELLED",
                rooms: [{ status: "PENDING_PAYMENT" }, { status: "CONFIRMED" }],
            },
        ],
    ])("is false when %s", (_label, overrides) => {
        expect(isPaymentOverdue(buildReservation(overrides), NOW)).toBe(false);
    });
});
