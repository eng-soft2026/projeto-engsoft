import { describe, expect, it } from "vitest";
import {
    buildOverlapWhere,
    hasDateConflict,
} from "../../../src/modules/availability/date-range.js";
import { calendarDateToDate } from "../../../src/utils/calendar-date.js";

const EXISTING = Object.freeze({
    checkIn: calendarDateToDate("2027-03-10"),
    checkOut: calendarDateToDate("2027-03-14"),
});

const CONFLICT_MATRIX = Object.freeze([
    ["ends before the existing stay", "2027-03-05", "2027-03-08", false],
    ["ends on the existing check-in", "2027-03-08", "2027-03-10", false],
    ["overlaps the existing start", "2027-03-08", "2027-03-11", true],
    ["starts on the existing check-in", "2027-03-10", "2027-03-12", true],
    ["is contained in the existing stay", "2027-03-11", "2027-03-13", true],
    ["is identical to the existing stay", "2027-03-10", "2027-03-14", true],
    ["contains the existing stay", "2027-03-09", "2027-03-15", true],
    ["ends on the existing check-out", "2027-03-12", "2027-03-14", true],
    ["overlaps the existing end", "2027-03-13", "2027-03-16", true],
    ["starts on the existing check-out", "2027-03-14", "2027-03-16", false],
    ["starts after the existing stay", "2027-03-20", "2027-03-22", false],
    ["is one night on the last night", "2027-03-13", "2027-03-14", true],
    ["is one night on the check-out day", "2027-03-14", "2027-03-15", false],
]);

function toRange(checkIn, checkOut) {
    return {
        checkIn: calendarDateToDate(checkIn),
        checkOut: calendarDateToDate(checkOut),
    };
}

function matchesWhere(where, record) {
    return Object.entries(where).every(([field, condition]) => {
        const value = record[field];
        if (condition.lt !== undefined) {
            return value < condition.lt;
        }
        return value > condition.gt;
    });
}

describe("availability conflict matrix (RN037, half-open periods)", () => {
    it.each(CONFLICT_MATRIX)(
        "a new stay that %s conflicts: %s",
        (name, checkIn, checkOut, expected) => {
            const candidate = toRange(checkIn, checkOut);

            expect(hasDateConflict(candidate, EXISTING)).toBe(expected);
            expect(hasDateConflict(EXISTING, candidate)).toBe(expected);
        },
    );

    it.each(CONFLICT_MATRIX)(
        "the database condition agrees when a new stay %s",
        (name, checkIn, checkOut, expected) => {
            const where = buildOverlapWhere(
                toRange(checkIn, checkOut),
                "checkIn",
                "checkOut",
            );

            expect(matchesWhere(where, EXISTING)).toBe(expected);
        },
    );

    it("treats a block with the same dates as a reservation the same way", () => {
        const block = { startAt: EXISTING.checkIn, endAt: EXISTING.checkOut };

        for (const [, checkIn, checkOut, expected] of CONFLICT_MATRIX) {
            const where = buildOverlapWhere(toRange(checkIn, checkOut));

            expect(matchesWhere(where, block)).toBe(expected);
        }
    });
});
