import { describe, expect, it } from "vitest";
import { ConflictError } from "../../../src/lib/errors.js";
import {
    assertRefundWithinBalance,
    assignRoomRefunds,
    assertInstallmentsAllowed,
    assertReservationPayable,
    calculatePlatformFees,
    getMaxInstallments,
    getRefundableBalance,
    isSamePaymentRequest,
    resolvePaymentExpiresAt,
} from "../../../src/modules/payments/payment-rules.js";

const NOW = new Date("2026-12-09T12:00:00.000Z");

function expectRefundConflict(action) {
    expect(action).toThrow(ConflictError);
    try {
        action();
    } catch (error) {
        expect(error.code).toBe("REFUND_FAILED");
    }
}

describe("assertInstallmentsAllowed (RN062)", () => {
    it.each([
        ["CREDIT_CARD", 1, "100.00"],
        ["DEBIT_CARD", 1, "2000.00"],
        ["PIX", 1, "2000.00"],
        ["CREDIT_CARD", 2, "1500.01"],
        ["CREDIT_CARD", 12, "1500.01"],
    ])("accepts %s in %i over %s", (method, installments, grossAmount) => {
        expect(() =>
            assertInstallmentsAllowed({ method, installments, grossAmount }),
        ).not.toThrow();
    });

    it.each([
        ["CREDIT_CARD", 2, "1500.00"],
        ["CREDIT_CARD", 12, "1499.99"],
        ["DEBIT_CARD", 2, "2000.00"],
        ["PIX", 2, "2000.00"],
    ])("refuses %s in %i over %s", (method, installments, grossAmount) => {
        expect(() =>
            assertInstallmentsAllowed({ method, installments, grossAmount }),
        ).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
    });
});

describe("assertInstallmentsAllowed over the installment range (RN062)", () => {
    const INSTALLMENTS = Array.from({ length: 12 }, (_, index) => index + 1);

    it.each(INSTALLMENTS)("accepts %i installments over 1500.01", (count) => {
        expect(() =>
            assertInstallmentsAllowed({
                method: "CREDIT_CARD",
                installments: count,
                grossAmount: "1500.01",
            }),
        ).not.toThrow();
    });

    it.each(INSTALLMENTS.filter((count) => count > 1))(
        "refuses %i installments over 1500.00",
        (count) => {
            expect(() =>
                assertInstallmentsAllowed({
                    method: "CREDIT_CARD",
                    installments: count,
                    grossAmount: "1500.00",
                }),
            ).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
        },
    );
});

describe("getMaxInstallments", () => {
    it.each([
        ["CREDIT_CARD", "1500.00", 1],
        ["CREDIT_CARD", "1500.01", 12],
        ["DEBIT_CARD", "1500.01", 1],
        ["PIX", "1500.01", 1],
    ])("allows %s over %s up to %i", (method, grossAmount, expected) => {
        expect(getMaxInstallments({ method, grossAmount })).toBe(expected);
    });
});

describe("calculatePlatformFees (RN060, RN061)", () => {
    it.each([
        ["1500.00", "150.00", "150.00"],
        ["1500.01", "150.00", "150.00"],
        ["123.49", "12.34", "12.34"],
        ["0.09", "0.00", "0.00"],
    ])("charges 10%% rounded down over %s", (gross, serviceFee, commission) => {
        const fees = calculatePlatformFees(gross);

        expect(fees.serviceFee.toFixed(2)).toBe(serviceFee);
        expect(fees.platformCommission.toFixed(2)).toBe(commission);
    });
});

describe("resolvePaymentExpiresAt", () => {
    const HOLD = new Date(NOW.getTime() + 10 * 60 * 1000);

    it.each(["CREDIT_CARD", "DEBIT_CARD"])(
        "has no expiration for %s",
        (method) => {
            expect(
                resolvePaymentExpiresAt({
                    method,
                    holdExpiresAt: HOLD,
                    now: NOW,
                }),
            ).toBeNull();
        },
    );

    it("makes a PIX expire with the hold", () => {
        expect(
            resolvePaymentExpiresAt({
                method: "PIX",
                holdExpiresAt: HOLD,
                now: NOW,
            }),
        ).toBe(HOLD);
    });

    it.each([
        [60 * 1000, false],
        [60 * 1000 - 1, true],
    ])("with %i ms left refuses a PIX: %s", (remainingMs, isRefused) => {
        const resolve = () =>
            resolvePaymentExpiresAt({
                method: "PIX",
                holdExpiresAt: new Date(NOW.getTime() + remainingMs),
                now: NOW,
            });

        if (isRefused) {
            expect(resolve).toThrow(
                expect.objectContaining({ code: "PAYMENT_FAILED" }),
            );
            return;
        }
        expect(resolve()).toEqual(new Date(NOW.getTime() + remainingMs));
    });
});

describe("assertReservationPayable", () => {
    it("accepts a pending reservation inside the hold", () => {
        expect(() =>
            assertReservationPayable(
                {
                    status: "PENDING_PAYMENT",
                    holdExpiresAt: new Date(NOW.getTime() + 1),
                },
                NOW,
            ),
        ).not.toThrow();
    });

    it.each([
        ["CONFIRMED", NOW, "INVALID_RESERVATION_STATUS"],
        ["CANCELLED", NOW, "INVALID_RESERVATION_STATUS"],
        ["PENDING_PAYMENT", NOW, "HOLD_EXPIRED"],
        ["PENDING_PAYMENT", null, "HOLD_EXPIRED"],
    ])("refuses %s with the hold at %s", (status, holdExpiresAt, code) => {
        expect(() =>
            assertReservationPayable({ status, holdExpiresAt }, NOW),
        ).toThrow(expect.objectContaining({ code }));
    });
});

describe("isSamePaymentRequest", () => {
    const payment = {
        method: "CREDIT_CARD",
        installments: 2,
        amount: "2200.00",
    };

    it("compares method, installments and amount", () => {
        expect(
            isSamePaymentRequest(payment, { ...payment, amount: "2200" }),
        ).toBe(true);
        expect(
            isSamePaymentRequest(payment, { ...payment, method: "PIX" }),
        ).toBe(false);
        expect(
            isSamePaymentRequest(payment, { ...payment, installments: 3 }),
        ).toBe(false);
        expect(
            isSamePaymentRequest(payment, { ...payment, amount: "2200.01" }),
        ).toBe(false);
    });
});

describe("assignRoomRefunds (RN065)", () => {
    const ROOM = Object.freeze({
        reservationRoomId: "room-1",
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        amount: "1100.00",
    });

    function buildPayment(id, createdAt, refundedRoomIds = [], amount) {
        return {
            id,
            amount: amount ?? "2200.00",
            createdAt: new Date(createdAt),
            refunds: refundedRoomIds.map((reservationRoomId) => ({
                reservationRoomId,
                amount: "1100.00",
            })),
        };
    }

    it("refunds the room total on the first paid payment made after it", () => {
        const payments = [
            buildPayment("older", "2026-11-30T10:00:00.000Z"),
            buildPayment("paid", "2026-12-01T10:05:00.000Z"),
            buildPayment("later", "2026-12-02T10:05:00.000Z"),
        ];

        expect(assignRoomRefunds(payments, [ROOM])).toEqual([
            {
                paymentId: "paid",
                reservationRoomId: "room-1",
                amount: "1100.00",
            },
        ]);
    });

    it("skips a payment that already refunds the room", () => {
        const payments = [
            buildPayment("late", "2026-12-01T10:05:00.000Z", ["room-1"]),
            buildPayment("paid", "2026-12-01T10:06:00.000Z"),
        ];

        expect(assignRoomRefunds(payments, [ROOM])).toEqual([
            {
                paymentId: "paid",
                reservationRoomId: "room-1",
                amount: "1100.00",
            },
        ]);
    });

    it("leaves out a room without a paid payment or with a zero amount", () => {
        const payments = [buildPayment("older", "2026-11-30T10:00:00.000Z")];

        expect(assignRoomRefunds(payments, [ROOM])).toEqual([]);
        expect(
            assignRoomRefunds(
                [buildPayment("paid", "2026-12-01T10:05:00.000Z")],
                [{ ...ROOM, amount: "0.00" }],
            ),
        ).toEqual([]);
    });

    it("accepts successive partial refunds up to the paid amount (RF093)", () => {
        const payments = [
            buildPayment("paid", "2026-12-01T10:05:00.000Z", ["room-0"]),
        ];

        expect(assignRoomRefunds(payments, [ROOM])).toEqual([
            {
                paymentId: "paid",
                reservationRoomId: "room-1",
                amount: "1100.00",
            },
        ]);
    });

    it("refuses with 409 a refund that takes the sum above the paid amount", () => {
        const payments = [
            buildPayment(
                "paid",
                "2026-12-01T10:05:00.000Z",
                ["room-0", "room-2"],
                "2200.00",
            ),
        ];

        expectRefundConflict(() => assignRoomRefunds(payments, [ROOM]));
    });

    it("counts every room of the same request against the paid amount", () => {
        const payments = [buildPayment("paid", "2026-12-01T10:05:00.000Z")];
        const rooms = ["room-1", "room-2", "room-3"].map(
            (reservationRoomId) => ({ ...ROOM, reservationRoomId }),
        );

        expectRefundConflict(() => assignRoomRefunds(payments, rooms));
        expect(assignRoomRefunds(payments, rooms.slice(0, 2))).toHaveLength(2);
    });

    it("rounds the refund down to cents (DT020)", () => {
        const payments = [buildPayment("paid", "2026-12-01T10:05:00.000Z")];

        expect(
            assignRoomRefunds(payments, [{ ...ROOM, amount: "1100.009" }]),
        ).toEqual([
            {
                paymentId: "paid",
                reservationRoomId: "room-1",
                amount: "1100.00",
            },
        ]);
    });
});

describe("refundable balance (RF093)", () => {
    it("subtracts every refund of the payment from the paid amount", () => {
        const balance = getRefundableBalance({
            amount: "2200.00",
            refunds: [{ amount: "1100.00" }, { amount: "550.50" }],
        });

        expect(balance.toFixed(2)).toBe("549.50");
    });

    it("accepts the exact balance and refuses one cent above it", () => {
        expect(() =>
            assertRefundWithinBalance("549.50", "549.50"),
        ).not.toThrow();
        expectRefundConflict(() =>
            assertRefundWithinBalance("549.51", "549.50"),
        );
    });
});
