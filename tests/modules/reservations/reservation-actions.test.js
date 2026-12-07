import { describe, expect, it } from "vitest";
import {
    canCancelRoom,
    canChangeReservation,
    canCompleteReservation,
    canManagerCancelRoom,
    canMarkNoShow,
    getRefundPreview,
    hasStayOutcomeStatus,
    isWithinManagerDeadline,
    listStayChangeRefunds,
    resolveCheckInAt,
    resolveCheckOutAt,
    toChangeRooms,
} from "../../../src/modules/reservations/reservation-actions.js";

const CHECK_IN_AT = new Date("2026-12-10T17:00:00.000Z");
const POLICY = Object.freeze({
    refundDeadline: "2026-12-09T17:00:00.000Z",
    isRefundable: true,
});

function minutesBeforeCheckIn(minutes) {
    return new Date(CHECK_IN_AT.getTime() - minutes * 60 * 1000);
}

function buildRoom(overrides) {
    return {
        id: "reservation-room-1",
        roomId: "room-1",
        roomNumber: "101",
        roomTypeName: "Standard",
        status: "CONFIRMED",
        totalPrice: "1320.00",
        guests: [
            { id: "guest-1", fullName: "Ana Souza", birthDate: "1990-01-01" },
        ],
        ...overrides,
    };
}

function buildReservation(overrides) {
    return {
        status: "CONFIRMED",
        cancellationPolicy: POLICY,
        rooms: [buildRoom({})],
        checkOut: "2026-12-12",
        unit: { checkInTime: "14:00", checkOutTime: "12:00" },
        ...overrides,
    };
}

describe("resolveCheckInAt", () => {
    it("adds the 24-hour window back to the refund deadline", () => {
        expect(resolveCheckInAt(POLICY)).toEqual(CHECK_IN_AT);
    });

    it("returns null without a cancellation policy", () => {
        expect(resolveCheckInAt(null)).toBeNull();
    });
});

describe("getRefundPreview (RN039, RN077, RN112)", () => {
    it.each([
        ["23h59", 23 * 60 + 59, false],
        ["24h00", 24 * 60, true],
        ["24h01", 24 * 60 + 1, true],
    ])(
        "with %s before check-in refunds: %s",
        (_label, minutes, isRefundable) => {
            const preview = getRefundPreview({
                checkInAt: CHECK_IN_AT,
                now: minutesBeforeCheckIn(minutes),
                room: buildRoom({}),
            });

            expect(preview).toEqual({
                isPaid: true,
                isRefundable,
                refundAmount: isRefundable ? "1320.00" : null,
            });
        },
    );

    it("never refunds a room pending payment", () => {
        const preview = getRefundPreview({
            checkInAt: CHECK_IN_AT,
            now: minutesBeforeCheckIn(48 * 60),
            room: buildRoom({ status: "PENDING_PAYMENT" }),
        });

        expect(preview).toEqual({
            isPaid: false,
            isRefundable: false,
            refundAmount: null,
        });
    });
});

describe("canCancelRoom (RN044)", () => {
    it.each(["CONFIRMED", "PENDING_PAYMENT"])(
        "allows an active %s room",
        (status) => {
            expect(
                canCancelRoom(buildReservation({}), buildRoom({ status })),
            ).toBe(true);
        },
    );

    it.each(["CANCELLED", "COMPLETED", "NO_SHOW"])(
        "refuses a %s room",
        (status) => {
            expect(
                canCancelRoom(buildReservation({}), buildRoom({ status })),
            ).toBe(false);
        },
    );

    it("refuses a finished reservation", () => {
        expect(
            canCancelRoom(
                buildReservation({ status: "COMPLETED" }),
                buildRoom({}),
            ),
        ).toBe(false);
    });
});

describe("canChangeReservation (RN041, RN042)", () => {
    it.each([
        ["23h59", 23 * 60 + 59, false],
        ["24h00", 24 * 60, true],
        ["24h01", 24 * 60 + 1, true],
    ])("with %s before check-in allows: %s", (_label, minutes, expected) => {
        expect(
            canChangeReservation(
                buildReservation({}),
                minutesBeforeCheckIn(minutes),
            ),
        ).toBe(expected);
    });

    it.each(["PENDING_PAYMENT", "CANCELLED", "COMPLETED"])(
        "refuses a %s reservation",
        (status) => {
            expect(
                canChangeReservation(
                    buildReservation({ status }),
                    minutesBeforeCheckIn(72 * 60),
                ),
            ).toBe(false);
        },
    );

    it("refuses without an active room or a policy", () => {
        const now = minutesBeforeCheckIn(72 * 60);

        expect(
            canChangeReservation(
                buildReservation({
                    status: "PARTIALLY_CANCELLED",
                    rooms: [buildRoom({ status: "CANCELLED" })],
                }),
                now,
            ),
        ).toBe(false);
        expect(
            canChangeReservation(
                buildReservation({ cancellationPolicy: null }),
                now,
            ),
        ).toBe(false);
    });
});

describe("listStayChangeRefunds (RN043)", () => {
    it("refunds only paid active rooms", () => {
        const reservation = buildReservation({
            rooms: [
                buildRoom({}),
                buildRoom({
                    id: "reservation-room-2",
                    roomNumber: "102",
                    status: "CANCELLED",
                }),
            ],
        });

        expect(listStayChangeRefunds(reservation)).toEqual([
            {
                reservationRoomId: "reservation-room-1",
                roomNumber: "101",
                amount: "1320.00",
            },
        ]);
    });
});

describe("toChangeRooms", () => {
    it("maps active rooms to the guest form shape", () => {
        expect(toChangeRooms(buildReservation({}))).toEqual([
            {
                id: "room-1",
                number: "101",
                roomTypeName: "Standard",
                guests: [{ fullName: "Ana Souza", birthDate: "1990-01-01" }],
            },
        ]);
    });
});

describe("canManagerCancelRoom (RN040)", () => {
    it.each([
        ["47h59", 47 * 60 + 59, false],
        ["48h00", 48 * 60, true],
        ["48h01", 48 * 60 + 1, true],
    ])(
        "allows the manager at %s before check-in: %s",
        (_, minutes, allowed) => {
            const now = minutesBeforeCheckIn(minutes);

            expect(isWithinManagerDeadline(CHECK_IN_AT, now)).toBe(allowed);
            expect(
                canManagerCancelRoom(buildReservation(), buildRoom({}), now),
            ).toBe(allowed);
        },
    );

    it("refuses a cancelled room or a missing policy", () => {
        const now = minutesBeforeCheckIn(72 * 60);

        expect(
            canManagerCancelRoom(
                buildReservation(),
                buildRoom({ status: "CANCELLED" }),
                now,
            ),
        ).toBe(false);
        expect(
            canManagerCancelRoom(
                buildReservation({ cancellationPolicy: null }),
                buildRoom({}),
                now,
            ),
        ).toBe(false);
    });
});

describe("stay outcomes (no-show, complete)", () => {
    const CHECK_OUT_AT = new Date("2026-12-12T15:00:00.000Z");

    it("resolves the check-out instant in the business time zone", () => {
        expect(resolveCheckOutAt(buildReservation())).toEqual(CHECK_OUT_AT);
        expect(resolveCheckOutAt(buildReservation({ unit: null }))).toBeNull();
    });

    it("needs a confirmed reservation whose remaining rooms are confirmed", () => {
        expect(hasStayOutcomeStatus(buildReservation())).toBe(true);
        expect(
            hasStayOutcomeStatus(
                buildReservation({
                    status: "PARTIALLY_CANCELLED",
                    rooms: [buildRoom({}), buildRoom({ status: "CANCELLED" })],
                }),
            ),
        ).toBe(true);
        expect(
            hasStayOutcomeStatus(
                buildReservation({ status: "PENDING_PAYMENT" }),
            ),
        ).toBe(false);
        expect(
            hasStayOutcomeStatus(
                buildReservation({
                    rooms: [buildRoom({ status: "PENDING_PAYMENT" })],
                }),
            ),
        ).toBe(false);
        expect(
            hasStayOutcomeStatus(
                buildReservation({
                    rooms: [buildRoom({ status: "CANCELLED" })],
                }),
            ),
        ).toBe(false);
    });

    it("enables the no-show from the check-in time", () => {
        const reservation = buildReservation();

        expect(canMarkNoShow(reservation, minutesBeforeCheckIn(1))).toBe(false);
        expect(canMarkNoShow(reservation, CHECK_IN_AT)).toBe(true);
    });

    it("enables completion from the check-out time", () => {
        const reservation = buildReservation();
        const justBefore = new Date(CHECK_OUT_AT.getTime() - 60 * 1000);

        expect(canCompleteReservation(reservation, justBefore)).toBe(false);
        expect(canCompleteReservation(reservation, CHECK_OUT_AT)).toBe(true);
        expect(
            canCompleteReservation(
                buildReservation({ status: "COMPLETED" }),
                CHECK_OUT_AT,
            ),
        ).toBe(false);
    });
});
