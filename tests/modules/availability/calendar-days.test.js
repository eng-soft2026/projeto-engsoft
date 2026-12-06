import { describe, expect, it } from "vitest";
import { ROOM_STATUSES } from "../../../src/constants/room-statuses.js";
import {
    CALENDAR_DAY_STATES,
    buildCalendarDays,
    formatCalendarMonthLabel,
    getCalendarGridRange,
    getCalendarMonth,
    groupCalendarWeeks,
    isValidCalendarMonth,
    listWeekdayLabels,
    shiftCalendarMonth,
} from "../../../src/modules/availability/calendar-days.js";

const ROOM_A = Object.freeze({
    id: "room-a",
    number: "101",
    status: ROOM_STATUSES.AVAILABLE,
    isRoomTypeActive: true,
});

const ROOM_B = Object.freeze({
    id: "room-b",
    number: "102",
    status: ROOM_STATUSES.AVAILABLE,
    isRoomTypeActive: true,
});

function buildOccupancy(overrides = {}) {
    return {
        today: "2026-12-06",
        rooms: [ROOM_A, ROOM_B],
        unitBlocks: [],
        roomBlocks: [],
        reservations: [],
        ...overrides,
    };
}

function findDay(days, date) {
    return days.find((day) => day.date === date);
}

function findRoomState(days, date, roomId) {
    return findDay(days, date).rooms.find((room) => room.roomId === roomId)
        .state;
}

describe("getCalendarGridRange", () => {
    it("covers whole weeks from Sunday with a half-open end", () => {
        expect(getCalendarGridRange("2026-12")).toEqual({
            month: "2026-12",
            from: "2026-11-29",
            to: "2027-01-03",
        });
    });

    it("starts on the first day when the month starts on Sunday", () => {
        expect(getCalendarGridRange("2026-02")).toEqual({
            month: "2026-02",
            from: "2026-02-01",
            to: "2026-03-01",
        });
    });
});

describe("calendar month helpers", () => {
    it("accepts only real months in yyyy-MM", () => {
        expect(isValidCalendarMonth("2026-12")).toBe(true);
        expect(isValidCalendarMonth("2026-13")).toBe(false);
        expect(isValidCalendarMonth("2026-1")).toBe(false);
        expect(isValidCalendarMonth(undefined)).toBe(false);
    });

    it("shifts across the year boundary", () => {
        expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
        expect(shiftCalendarMonth("2026-01", -1)).toBe("2025-12");
    });

    it("reads the month of a calendar date", () => {
        expect(getCalendarMonth("2026-12-06")).toBe("2026-12");
    });

    it("formats the month label and weekdays in Portuguese", () => {
        expect(formatCalendarMonthLabel("2026-12")).toBe("dezembro de 2026");
        expect(listWeekdayLabels()).toEqual([
            "dom",
            "seg",
            "ter",
            "qua",
            "qui",
            "sex",
            "sab",
        ]);
    });
});

describe("buildCalendarDays", () => {
    const range = getCalendarGridRange("2026-12");

    it("builds one day per grid date marking the days of other months", () => {
        const days = buildCalendarDays(range, buildOccupancy());

        expect(days).toHaveLength(35);
        expect(days[0]).toMatchObject({
            date: "2026-11-29",
            dayOfMonth: 29,
            isCurrentMonth: false,
        });
        expect(findDay(days, "2026-12-01").isCurrentMonth).toBe(true);
        expect(days.at(-1)).toMatchObject({
            date: "2027-01-02",
            isCurrentMonth: false,
        });
        expect(findDay(days, "2026-12-06").isToday).toBe(true);
        expect(groupCalendarWeeks(days)).toHaveLength(5);
    });

    it("keeps the check-out day free for a new check-in", () => {
        const days = buildCalendarDays(
            range,
            buildOccupancy({
                reservations: [
                    {
                        id: "item-1",
                        roomId: ROOM_A.id,
                        reservationCode: "R-1",
                        checkIn: "2026-12-10",
                        checkOut: "2026-12-12",
                    },
                ],
            }),
        );

        expect(findRoomState(days, "2026-12-09", ROOM_A.id)).toBe(
            CALENDAR_DAY_STATES.FREE,
        );
        expect(findDay(days, "2026-12-10").rooms[0]).toEqual({
            roomId: ROOM_A.id,
            state: CALENDAR_DAY_STATES.RESERVED,
            reservationCode: "R-1",
        });
        expect(findRoomState(days, "2026-12-11", ROOM_A.id)).toBe(
            CALENDAR_DAY_STATES.RESERVED,
        );
        expect(findRoomState(days, "2026-12-12", ROOM_A.id)).toBe(
            CALENDAR_DAY_STATES.FREE,
        );
        expect(findRoomState(days, "2026-12-10", ROOM_B.id)).toBe(
            CALENDAR_DAY_STATES.FREE,
        );
    });

    it("shows a stay that crosses the month edges", () => {
        const days = buildCalendarDays(
            range,
            buildOccupancy({
                reservations: [
                    {
                        id: "item-1",
                        roomId: ROOM_B.id,
                        reservationCode: "R-2",
                        checkIn: "2026-11-20",
                        checkOut: "2026-12-02",
                    },
                    {
                        id: "item-2",
                        roomId: ROOM_B.id,
                        reservationCode: "R-3",
                        checkIn: "2026-12-31",
                        checkOut: "2027-01-05",
                    },
                ],
            }),
        );

        expect(findRoomState(days, "2026-11-29", ROOM_B.id)).toBe(
            CALENDAR_DAY_STATES.RESERVED,
        );
        expect(findRoomState(days, "2026-12-01", ROOM_B.id)).toBe(
            CALENDAR_DAY_STATES.RESERVED,
        );
        expect(findRoomState(days, "2026-12-02", ROOM_B.id)).toBe(
            CALENDAR_DAY_STATES.FREE,
        );
        expect(findRoomState(days, "2027-01-02", ROOM_B.id)).toBe(
            CALENDAR_DAY_STATES.RESERVED,
        );
    });

    it("blocks every room during a unit block and one room during a room block", () => {
        const days = buildCalendarDays(
            range,
            buildOccupancy({
                unitBlocks: [
                    {
                        id: "block-1",
                        unitId: "unit-1",
                        startDate: "2026-12-20",
                        endDate: "2026-12-22",
                        reason: "Reforma",
                    },
                ],
                roomBlocks: [
                    {
                        id: "block-2",
                        roomId: ROOM_B.id,
                        startDate: "2026-12-15",
                        endDate: "2026-12-16",
                        reason: "Pintura",
                    },
                ],
            }),
        );

        expect(findDay(days, "2026-12-21").counts).toEqual({
            FREE: 0,
            RESERVED: 0,
            BLOCKED: 2,
        });
        expect(findDay(days, "2026-12-21").rooms[0].blockReason).toBe(
            "Reforma",
        );
        expect(findDay(days, "2026-12-22").counts.FREE).toBe(2);
        expect(findDay(days, "2026-12-15").counts).toEqual({
            FREE: 1,
            RESERVED: 0,
            BLOCKED: 1,
        });
        expect(findRoomState(days, "2026-12-15", ROOM_A.id)).toBe(
            CALENDAR_DAY_STATES.FREE,
        );
    });

    it("counts a room out of operation as blocked", () => {
        const days = buildCalendarDays(
            range,
            buildOccupancy({
                rooms: [
                    { ...ROOM_A, status: ROOM_STATUSES.MAINTENANCE },
                    { ...ROOM_B, isRoomTypeActive: false },
                ],
            }),
        );

        expect(findDay(days, "2026-12-01").counts.BLOCKED).toBe(2);
    });

    it("shows the reservation over a block on the same night", () => {
        const days = buildCalendarDays(
            range,
            buildOccupancy({
                rooms: [{ ...ROOM_A, status: ROOM_STATUSES.MAINTENANCE }],
                reservations: [
                    {
                        id: "item-1",
                        roomId: ROOM_A.id,
                        reservationCode: "R-4",
                        checkIn: "2026-12-03",
                        checkOut: "2026-12-04",
                    },
                ],
            }),
        );

        expect(findRoomState(days, "2026-12-03", ROOM_A.id)).toBe(
            CALENDAR_DAY_STATES.RESERVED,
        );
    });
});
