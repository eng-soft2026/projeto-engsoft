import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../../../src/constants/time-zone.js";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ConflictError, ERROR_CODES } from "../../../src/lib/errors.js";
import { evaluateCancellation } from "../../../src/modules/reservations/cancellation-rules.js";
import { assertReservationChangeable } from "../../../src/modules/reservations/change-rules.js";
import { zonedDateTimeToDate } from "../../../src/utils/calendar-date.js";

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

const CHECK_IN_DATE = "2026-03-10";
const CHECK_IN_TIME = "14:00";
const checkIn = zonedDateTimeToDate(
    CHECK_IN_DATE,
    CHECK_IN_TIME,
    BUSINESS_TIME_ZONE,
);

function nowBeforeCheckIn({ hours, minutes = 0 }) {
    return new Date(
        checkIn.getTime() - hours * MS_PER_HOUR - minutes * MS_PER_MINUTE,
    );
}

function catchError(callback) {
    try {
        callback();
    } catch (error) {
        return error;
    }
    return null;
}

describe("check-in instant in America/Sao_Paulo", () => {
    it("reads the unit check-in time as São Paulo wall clock (UTC-3)", () => {
        expect(checkIn.toISOString()).toBe("2026-03-10T17:00:00.000Z");
    });
});

describe("customer cancellation boundary at 24 h 00 min (RN039, RN077)", () => {
    it.each([
        ["24 h 01 min", { hours: 24, minutes: 1 }, true],
        ["24 h 00 min", { hours: 24 }, true],
        ["23 h 59 min", { hours: 23, minutes: 59 }, false],
        ["after check-in", { hours: -1 }, false],
    ])("with %s of notice refunds = %s", (_label, notice, isRefundable) => {
        const result = evaluateCancellation({
            requestedByRole: USER_ROLES.CUSTOMER,
            checkIn,
            now: nowBeforeCheckIn(notice),
        });

        expect(result).toEqual({ isRefundable });
    });
});

describe("manager cancellation boundary at 48 h 00 min (RN040)", () => {
    it.each([
        ["48 h 01 min", { hours: 48, minutes: 1 }],
        ["48 h 00 min", { hours: 48 }],
    ])("with %s of notice cancels with full refund", (_label, notice) => {
        const result = evaluateCancellation({
            requestedByRole: USER_ROLES.MANAGER,
            checkIn,
            now: nowBeforeCheckIn(notice),
        });

        expect(result).toEqual({ isRefundable: true });
    });

    it.each([
        ["47 h 59 min", { hours: 47, minutes: 59 }],
        ["24 h 00 min", { hours: 24 }],
    ])("with %s of notice refuses with a conflict", (_label, notice) => {
        const error = catchError(() =>
            evaluateCancellation({
                requestedByRole: USER_ROLES.MANAGER,
                checkIn,
                now: nowBeforeCheckIn(notice),
            }),
        );

        expect(error).toBeInstanceOf(ConflictError);
        expect(error).toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
        });
    });
});

describe("change boundary at 24 h 00 min (RN041, RN042)", () => {
    const changeable = {
        status: RESERVATION_STATUSES.CONFIRMED,
        activeRoomCount: 1,
        checkIn,
    };

    it.each([
        ["24 h 01 min", { hours: 24, minutes: 1 }],
        ["24 h 00 min", { hours: 24 }],
    ])("with %s of notice accepts the change", (_label, notice) => {
        expect(() =>
            assertReservationChangeable({
                ...changeable,
                now: nowBeforeCheckIn(notice),
            }),
        ).not.toThrow();
    });

    it.each([
        ["23 h 59 min", { hours: 23, minutes: 59 }],
        ["after check-in", { hours: -1 }],
    ])("with %s of notice refuses with a conflict", (_label, notice) => {
        const error = catchError(() =>
            assertReservationChangeable({
                ...changeable,
                now: nowBeforeCheckIn(notice),
            }),
        );

        expect(error).toBeInstanceOf(ConflictError);
        expect(error).toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        });
    });

    it.each([
        [RESERVATION_STATUSES.PENDING_PAYMENT, 1],
        [RESERVATION_STATUSES.CANCELLED, 0],
        [RESERVATION_STATUSES.PARTIALLY_CANCELLED, 0],
    ])("refuses a %s reservation with %i active rooms", (status, count) => {
        const error = catchError(() =>
            assertReservationChangeable({
                status,
                activeRoomCount: count,
                checkIn,
                now: nowBeforeCheckIn({ hours: 72 }),
            }),
        );

        expect(error).toBeInstanceOf(ConflictError);
        expect(error).toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        });
    });
});
