import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    assertReservationChangeable,
    RESERVATION_CHANGE_TYPES,
    resolveChangeType,
} from "../../../src/modules/reservations/change-rules.js";

const now = new Date("2026-10-10T10:00:00Z");

const checkInInHours = (hours) =>
    new Date(now.getTime() + hours * 60 * 60 * 1000);

const catchError = (callback) => {
    try {
        callback();
    } catch (error) {
        return error;
    }
    return null;
};

const cannotBeChanged = {
    code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
};

const assertChangeable = (overrides = {}) =>
    assertReservationChangeable({
        status: "CONFIRMED",
        activeRoomCount: 1,
        checkIn: checkInInHours(48),
        now,
        ...overrides,
    });

describe("assertReservationChangeable", () => {
    it("accepts a confirmed reservation 24 hours or more before check-in (RN041)", () => {
        expect(() => assertChangeable()).not.toThrow();
        expect(() =>
            assertChangeable({ checkIn: checkInInHours(24) }),
        ).not.toThrow();
    });

    it("accepts a partially cancelled reservation with an active room", () => {
        expect(() =>
            assertChangeable({ status: "PARTIALLY_CANCELLED" }),
        ).not.toThrow();
    });

    it("refuses less than 24 hours before check-in (RN041, RN042)", () => {
        expect(
            catchError(() =>
                assertChangeable({ checkIn: checkInInHours(23.99) }),
            ),
        ).toMatchObject(cannotBeChanged);
    });

    it.each(["PENDING_PAYMENT", "CANCELLED", "COMPLETED", "NO_SHOW"])(
        "refuses a %s reservation",
        (status) => {
            expect(
                catchError(() => assertChangeable({ status })),
            ).toMatchObject(cannotBeChanged);
        },
    );

    it("refuses a reservation without active rooms", () => {
        expect(
            catchError(() =>
                assertChangeable({ activeRoomCount: 0, checkIn: null }),
            ),
        ).toMatchObject(cannotBeChanged);
    });
});

describe("resolveChangeType", () => {
    it("is a stay change when rooms are given", () => {
        expect(resolveChangeType({ roomIds: ["room-1"] })).toBe(
            RESERVATION_CHANGE_TYPES.STAY,
        );
    });

    it("is a guests change otherwise", () => {
        expect(resolveChangeType({ guests: [] })).toBe(
            RESERVATION_CHANGE_TYPES.GUESTS,
        );
    });
});
