import { describe, expect, it } from "vitest";
import {
    listOverbookingAlerts,
    resolveAdminDashboardWindows,
    shiftCalendarDate,
} from "../../../src/modules/dashboard/admin-dashboard-rules.js";

const RANGE = {
    checkIn: new Date("2027-03-10T00:00:00.000Z"),
    checkOut: new Date("2027-03-12T00:00:00.000Z"),
};

function buildRoom(id, blocks = []) {
    return { id, blocks };
}

function buildUnit(id, rooms, { hotelName = "Hotel Mar", blocks = [] } = {}) {
    return {
        id,
        name: `Unidade ${id}`,
        hotel: { id: `hotel-${hotelName}`, name: hotelName },
        rooms,
        blocks,
    };
}

function soldNight(unitId, date) {
    return { unitId, stayDate: new Date(`${date}T00:00:00.000Z`) };
}

function blockOn(date) {
    return {
        startAt: new Date(`${date}T00:00:00.000Z`),
        endAt: new Date(new Date(`${date}T00:00:00.000Z`).getTime() + 864e5),
    };
}

describe("shiftCalendarDate", () => {
    it("moves across months and years", () => {
        expect(shiftCalendarDate("2026-12-20", 30)).toBe("2027-01-19");
        expect(shiftCalendarDate("2027-03-01", -1)).toBe("2027-02-28");
    });
});

describe("resolveAdminDashboardWindows", () => {
    it("uses the last 30 days for new users and the next 30 nights for overbooking", () => {
        expect(resolveAdminDashboardWindows("2026-12-06")).toEqual({
            newUsers: { from: "2026-11-06", to: "2026-12-06" },
            overbooking: { from: "2026-12-06", to: "2027-01-05" },
        });
    });
});

describe("listOverbookingAlerts", () => {
    it("returns no alert without excess", () => {
        const units = [buildUnit("u1", [buildRoom("r1"), buildRoom("r2")])];
        const soldNights = [soldNight("u1", "2027-03-10")];

        expect(
            listOverbookingAlerts({ units, soldNights, range: RANGE }),
        ).toEqual([]);
    });

    it("returns no alert when occupation equals the physical capacity", () => {
        const units = [buildUnit("u1", [buildRoom("r1")])];
        const soldNights = [soldNight("u1", "2027-03-10")];

        expect(
            listOverbookingAlerts({ units, soldNights, range: RANGE }),
        ).toEqual([]);
    });

    it("alerts when occupation is the physical capacity plus one", () => {
        const units = [buildUnit("u1", [buildRoom("r1")])];
        const soldNights = [
            soldNight("u1", "2027-03-10"),
            soldNight("u1", "2027-03-10"),
        ];

        expect(
            listOverbookingAlerts({ units, soldNights, range: RANGE }),
        ).toEqual([
            {
                hotelId: "hotel-Hotel Mar",
                hotelName: "Hotel Mar",
                unitId: "u1",
                unitName: "Unidade u1",
                date: "2027-03-10",
                occupied: 2,
                physicalCapacity: 1,
            },
        ]);
    });

    it("counts a room blocked after the sale as excess", () => {
        const units = [
            buildUnit("u1", [buildRoom("r1", [blockOn("2027-03-11")])]),
        ];
        const soldNights = [
            soldNight("u1", "2027-03-10"),
            soldNight("u1", "2027-03-11"),
        ];

        expect(
            listOverbookingAlerts({ units, soldNights, range: RANGE }),
        ).toMatchObject([
            { date: "2027-03-11", occupied: 1, physicalCapacity: 0 },
        ]);
    });

    it("sorts alerts by night, then hotel and unit names", () => {
        const units = [
            buildUnit("u2", [], { hotelName: "Hotel Sol" }),
            buildUnit("u1", [], { hotelName: "Hotel Mar" }),
        ];
        const soldNights = [
            soldNight("u2", "2027-03-10"),
            soldNight("u1", "2027-03-11"),
            soldNight("u1", "2027-03-10"),
        ];

        const alerts = listOverbookingAlerts({
            units,
            soldNights,
            range: RANGE,
        });

        expect(alerts.map(({ unitId, date }) => `${date}|${unitId}`)).toEqual([
            "2027-03-10|u1",
            "2027-03-10|u2",
            "2027-03-11|u1",
        ]);
    });
});
