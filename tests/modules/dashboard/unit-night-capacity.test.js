import { describe, expect, it } from "vitest";
import {
    evaluateUnitNights,
    isOverPhysicalCapacity,
} from "../../../src/modules/dashboard/unit-night-capacity.js";

const RANGE = {
    checkIn: new Date("2027-03-10T00:00:00.000Z"),
    checkOut: new Date("2027-03-12T00:00:00.000Z"),
};

describe("evaluateUnitNights", () => {
    it("pairs the physical capacity and the occupation of each unit night", () => {
        const unit = {
            id: "u1",
            rooms: [{ id: "r1", blocks: [] }],
            blocks: [
                {
                    startAt: new Date("2027-03-11T00:00:00.000Z"),
                    endAt: new Date("2027-03-12T00:00:00.000Z"),
                },
            ],
        };
        const soldNights = [
            { unitId: "u1", stayDate: new Date("2027-03-11T00:00:00.000Z") },
        ];

        expect(
            evaluateUnitNights({ units: [unit], soldNights, range: RANGE }),
        ).toEqual([
            { unit, date: "2027-03-10", physicalCapacity: 1, occupied: 0 },
            { unit, date: "2027-03-11", physicalCapacity: 0, occupied: 1 },
        ]);
    });
});

describe("isOverPhysicalCapacity", () => {
    it("is true only when occupation passes the physical capacity", () => {
        expect(
            isOverPhysicalCapacity({ occupied: 2, physicalCapacity: 2 }),
        ).toBe(false);
        expect(
            isOverPhysicalCapacity({ occupied: 3, physicalCapacity: 2 }),
        ).toBe(true);
    });
});
