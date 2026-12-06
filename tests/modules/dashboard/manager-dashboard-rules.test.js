import { describe, expect, it } from "vitest";
import {
    computeAverageTicket,
    computeOccupancy,
    computeRate,
    resolveDefaultPeriod,
} from "../../../src/modules/dashboard/manager-dashboard-rules.js";

const RANGE = {
    checkIn: new Date("2027-03-10T00:00:00.000Z"),
    checkOut: new Date("2027-03-12T00:00:00.000Z"),
};

function buildRoom(id, blocks = []) {
    return { id, blocks };
}

function buildUnit(id, rooms, blocks = []) {
    return { id, name: `Unidade ${id}`, rooms, blocks };
}

function soldNight(unitId, date) {
    return { unitId, stayDate: new Date(`${date}T00:00:00.000Z`) };
}

describe("resolveDefaultPeriod", () => {
    it("returns the current calendar month", () => {
        expect(resolveDefaultPeriod("2027-03-18")).toEqual({
            from: "2027-03-01",
            to: "2027-04-01",
        });
    });

    it("rolls December into January of the next year", () => {
        expect(resolveDefaultPeriod("2026-12-06")).toEqual({
            from: "2026-12-01",
            to: "2027-01-01",
        });
    });
});

describe("computeRate", () => {
    it("rounds the percentage down to two places", () => {
        expect(computeRate(1, 3)).toBe("33.33");
        expect(computeRate(2, 3)).toBe("66.66");
    });

    it("returns zero without available nights", () => {
        expect(computeRate(0, 0)).toBe("0.00");
    });
});

describe("computeAverageTicket", () => {
    it("divides the gross amount by the reservations, rounding down", () => {
        expect(computeAverageTicket("1000.00", 3)).toBe("333.33");
    });

    it("returns zero without reservations", () => {
        expect(computeAverageTicket("0", 0)).toBe("0.00");
    });
});

describe("computeOccupancy", () => {
    it("divides sold nights by the physical capacity of every night", () => {
        const units = [buildUnit("u1", [buildRoom("r1"), buildRoom("r2")])];

        const occupancy = computeOccupancy({
            units,
            soldNights: [soldNight("u1", "2027-03-10")],
            range: RANGE,
        });

        expect(occupancy).toEqual({
            soldNights: 1,
            availableNights: 4,
            rate: "25.00",
            overbookingAlerts: [],
        });
    });

    it("discounts room and unit blocks from the capacity", () => {
        const units = [
            buildUnit("u1", [
                buildRoom("r1", [
                    {
                        startAt: new Date("2027-03-10T00:00:00.000Z"),
                        endAt: new Date("2027-03-11T00:00:00.000Z"),
                    },
                ]),
                buildRoom("r2"),
            ]),
            buildUnit(
                "u2",
                [buildRoom("r3")],
                [
                    {
                        startAt: new Date("2027-03-01T00:00:00.000Z"),
                        endAt: new Date("2027-04-01T00:00:00.000Z"),
                    },
                ],
            ),
        ];

        const occupancy = computeOccupancy({
            units,
            soldNights: [],
            range: RANGE,
        });

        expect(occupancy.availableNights).toBe(3);
    });

    it("alerts nights where sold rooms exceed the physical capacity (RN051)", () => {
        const units = [buildUnit("u1", [buildRoom("r1")])];

        const occupancy = computeOccupancy({
            units,
            soldNights: [
                soldNight("u1", "2027-03-11"),
                soldNight("u1", "2027-03-11"),
                soldNight("u1", "2027-03-10"),
            ],
            range: RANGE,
        });

        expect(occupancy.overbookingAlerts).toEqual([
            {
                unitId: "u1",
                unitName: "Unidade u1",
                date: "2027-03-11",
                occupied: 2,
                physicalCapacity: 1,
            },
        ]);
        expect(occupancy.rate).toBe("150.00");
    });
});
