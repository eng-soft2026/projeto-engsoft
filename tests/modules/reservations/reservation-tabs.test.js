import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    isHoldActive,
    isHoldExpired,
    isReservationTab,
    RESERVATION_TABS,
    resolveReservationTab,
} from "../../../src/modules/reservations/reservation-tabs.js";

const NOW = new Date("2026-12-06T15:00:00.000Z");
const TODAY = "2026-12-06";
const CONTEXT = Object.freeze({ today: TODAY, now: NOW });
const ACTIVE_HOLD = "2026-12-06T15:10:00.000Z";
const EXPIRED_HOLD = "2026-12-06T14:50:00.000Z";

function buildReservation(overrides) {
    return {
        status: RESERVATION_STATUSES.CONFIRMED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        holdExpiresAt: null,
        ...overrides,
    };
}

describe("resolveReservationTab", () => {
    it.each([
        [
            "a confirmed stay that has not ended",
            { status: RESERVATION_STATUSES.CONFIRMED },
            RESERVATION_TABS.UPCOMING,
        ],
        [
            "a partially cancelled stay in progress",
            {
                status: RESERVATION_STATUSES.PARTIALLY_CANCELLED,
                checkIn: "2026-12-05",
                checkOut: "2026-12-07",
            },
            RESERVATION_TABS.UPCOMING,
        ],
        [
            "a pending payment with an active hold",
            {
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                holdExpiresAt: ACTIVE_HOLD,
            },
            RESERVATION_TABS.UPCOMING,
        ],
        [
            "a confirmed stay whose check-out is today",
            {
                status: RESERVATION_STATUSES.CONFIRMED,
                checkIn: "2026-12-04",
                checkOut: TODAY,
            },
            RESERVATION_TABS.PAST,
        ],
        [
            "a completed stay",
            { status: RESERVATION_STATUSES.COMPLETED },
            RESERVATION_TABS.PAST,
        ],
        [
            "a no-show",
            { status: RESERVATION_STATUSES.NO_SHOW },
            RESERVATION_TABS.PAST,
        ],
        [
            "a cancelled reservation",
            { status: RESERVATION_STATUSES.CANCELLED },
            RESERVATION_TABS.CANCELLED,
        ],
        [
            "a pending payment whose hold expired",
            {
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                holdExpiresAt: EXPIRED_HOLD,
            },
            RESERVATION_TABS.CANCELLED,
        ],
        [
            "a pending payment without a hold",
            { status: RESERVATION_STATUSES.PENDING_PAYMENT },
            RESERVATION_TABS.CANCELLED,
        ],
    ])("puts %s in its tab", (_label, overrides, tab) => {
        expect(
            resolveReservationTab(buildReservation(overrides), CONTEXT),
        ).toBe(tab);
    });
});

describe("hold helpers", () => {
    it("treats a hold that ends exactly now as expired", () => {
        const reservation = buildReservation({
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: NOW.toISOString(),
        });

        expect(isHoldActive(reservation, NOW)).toBe(false);
        expect(isHoldExpired(reservation, NOW)).toBe(true);
    });

    it("never marks a confirmed reservation as expired", () => {
        expect(isHoldExpired(buildReservation({}), NOW)).toBe(false);
    });

    it("accepts only the known tabs", () => {
        expect(isReservationTab(RESERVATION_TABS.PAST)).toBe(true);
        expect(isReservationTab("all")).toBe(false);
        expect(isReservationTab(undefined)).toBe(false);
    });
});
