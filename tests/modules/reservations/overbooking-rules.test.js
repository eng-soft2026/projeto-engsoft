import { describe, expect, it } from "vitest";
import {
    computeCommercialCapacity,
    evaluateNightCapacity,
    evaluateStayCapacity,
    listStayNights,
} from "../../../src/modules/reservations/overbooking-rules.js";

const DEC_10 = new Date("2026-12-10T00:00:00.000Z");
const DEC_11 = new Date("2026-12-11T00:00:00.000Z");
const DEC_12 = new Date("2026-12-12T00:00:00.000Z");
const STAY = { checkIn: DEC_10, checkOut: DEC_12 };

function buildRooms(count) {
    return Array.from({ length: count }, (_, index) => ({
        id: `room-${index}`,
        blocks: [],
    }));
}

function buildStays(count, stay = STAY) {
    return Array.from({ length: count }, () => ({ ...stay }));
}

describe("computeCommercialCapacity", () => {
    it.each([
        [10, 0, 10],
        [10, 10, 11],
        [9, 10, 9],
        [20, 5, 21],
        [0, 10, 0],
    ])(
        "%i rooms with %i%% sell up to %i (RN047, RN048)",
        (rooms, percent, expected) => {
            expect(computeCommercialCapacity(rooms, percent)).toBe(expected);
        },
    );
});

describe("evaluateNightCapacity", () => {
    it("allows up to the physical capacity with 0% and flags the exact limit", () => {
        expect(
            evaluateNightCapacity({
                physicalCapacity: 10,
                occupiedRooms: 9,
                requestedRooms: 1,
                percent: 0,
            }),
        ).toMatchObject({ isAllowed: true, isLimitReached: true });
    });

    it("refuses the limit plus one with 0% (RN050)", () => {
        expect(
            evaluateNightCapacity({
                physicalCapacity: 10,
                occupiedRooms: 10,
                requestedRooms: 1,
                percent: 0,
            }),
        ).toMatchObject({ isAllowed: false });
    });

    it("allows one more room over the physical capacity with 10% of 10 rooms", () => {
        expect(
            evaluateNightCapacity({
                physicalCapacity: 10,
                occupiedRooms: 10,
                requestedRooms: 1,
                percent: 10,
            }),
        ).toMatchObject({
            commercialCapacity: 11,
            isAllowed: true,
            isLimitReached: true,
        });
    });

    it("refuses the 10% limit plus one", () => {
        expect(
            evaluateNightCapacity({
                physicalCapacity: 10,
                occupiedRooms: 11,
                requestedRooms: 1,
                percent: 10,
            }),
        ).toMatchObject({ isAllowed: false });
    });

    it("does not flag the limit while capacity is left", () => {
        expect(
            evaluateNightCapacity({
                physicalCapacity: 10,
                occupiedRooms: 5,
                requestedRooms: 2,
                percent: 0,
            }),
        ).toMatchObject({ isAllowed: true, isLimitReached: false });
    });
});

describe("listStayNights", () => {
    it("lists every night from check-in to the day before check-out", () => {
        expect(listStayNights(STAY)).toEqual([DEC_10, DEC_11]);
    });
});

describe("evaluateStayCapacity", () => {
    it("counts a blocked room out of the physical capacity of its nights only", () => {
        const rooms = buildRooms(2);
        rooms[0].blocks.push({ startAt: DEC_11, endAt: DEC_12 });

        const result = evaluateStayCapacity({
            range: STAY,
            rooms,
            unitBlocks: [],
            occupyingStays: buildStays(1),
            requestedRooms: 1,
            percent: 0,
        });

        expect(result).toEqual({
            isAllowed: false,
            limitReachedNights: ["2026-12-10"],
        });
    });

    it("has no capacity on a night covered by a unit block", () => {
        const result = evaluateStayCapacity({
            range: STAY,
            rooms: buildRooms(5),
            unitBlocks: [{ startAt: DEC_10, endAt: DEC_11 }],
            occupyingStays: [],
            requestedRooms: 1,
            percent: 10,
        });

        expect(result.isAllowed).toBe(false);
    });

    it("ignores stays that end on the check-in night (back-to-back)", () => {
        const result = evaluateStayCapacity({
            range: STAY,
            rooms: buildRooms(1),
            unitBlocks: [],
            occupyingStays: buildStays(1, {
                checkIn: new Date("2026-12-08T00:00:00.000Z"),
                checkOut: DEC_10,
            }),
            requestedRooms: 1,
            percent: 0,
        });

        expect(result).toEqual({
            isAllowed: true,
            limitReachedNights: ["2026-12-10", "2026-12-11"],
        });
    });

    it("lists only the nights that reach the limit", () => {
        const result = evaluateStayCapacity({
            range: STAY,
            rooms: buildRooms(3),
            unitBlocks: [],
            occupyingStays: buildStays(2, {
                checkIn: DEC_11,
                checkOut: DEC_12,
            }),
            requestedRooms: 1,
            percent: 0,
        });

        expect(result).toEqual({
            isAllowed: true,
            limitReachedNights: ["2026-12-11"],
        });
    });
});
