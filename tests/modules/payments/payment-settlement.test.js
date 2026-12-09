import { describe, expect, it } from "vitest";
import {
    isReservationSettledBy,
    listFullRefunds,
} from "../../../src/modules/payments/payment-rules.js";

const NOW = new Date("2026-12-09T12:00:00.000Z");
const BEFORE = new Date("2026-12-09T11:50:00.000Z");
const AFTER = new Date("2026-12-09T12:10:00.000Z");
const PAYMENT = Object.freeze({
    id: "payment-1",
    amount: "1100.00",
    createdAt: NOW,
});

describe("isReservationSettledBy", () => {
    it.each([
        ["inside the deadline", {}, true],
        ["exactly at the deadline", { holdExpiresAt: NOW }, false],
        ["without a deadline", { holdExpiresAt: null }, false],
        ["when it is not pending", { status: "PARTIALLY_CANCELLED" }, false],
        ["with another amount", { totalAmount: "1100.01" }, false],
    ])("checks the reservation %s", (_label, overrides, expected) => {
        const reservation = {
            status: "PENDING_PAYMENT",
            holdExpiresAt: AFTER,
            totalAmount: "1100.00",
            ...overrides,
        };

        expect(isReservationSettledBy(PAYMENT, reservation, NOW)).toBe(
            expected,
        );
    });
});

describe("listFullRefunds (RN112)", () => {
    it("refunds only the rooms charged by the payment", () => {
        const buildRoom = (id, overrides) => ({
            id,
            totalPrice: "550.00",
            createdAt: BEFORE,
            cancelledAt: null,
            ...overrides,
        });

        const refunds = listFullRefunds(PAYMENT, [
            buildRoom("charged"),
            buildRoom("cancelled-later", { cancelledAt: AFTER }),
            buildRoom("cancelled-before", { cancelledAt: BEFORE }),
            buildRoom("added-later", { createdAt: AFTER }),
            buildRoom("free", { totalPrice: "0.00" }),
        ]);

        expect(refunds).toEqual([
            {
                paymentId: "payment-1",
                reservationRoomId: "charged",
                amount: "550.00",
            },
            {
                paymentId: "payment-1",
                reservationRoomId: "cancelled-later",
                amount: "550.00",
            },
        ]);
    });

    it("never refunds more than the payment amount, rounded down (RF093)", () => {
        const room = {
            totalPrice: "700.005",
            createdAt: BEFORE,
            cancelledAt: null,
        };

        const refunds = listFullRefunds(PAYMENT, [
            { ...room, id: "first" },
            { ...room, id: "second" },
            { ...room, id: "third" },
        ]);

        expect(refunds).toEqual([
            {
                paymentId: "payment-1",
                reservationRoomId: "first",
                amount: "700.00",
            },
            {
                paymentId: "payment-1",
                reservationRoomId: "second",
                amount: "400.00",
            },
        ]);
    });
});
