import { describe, expect, it } from "vitest";
import { RESERVATION_ROOM_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    buildDailyMetricRows,
    buildMetricScopeKey,
} from "../../../src/modules/dashboard/daily-metric-rules.js";

const DATE = new Date("2026-12-08T00:00:00.000Z");
const HOTEL_ID = "hotel-1";
const UNIT_ID = "unit-1";
const ROOM_TYPE_ID = "type-1";
const OTHER_ROOM_TYPE_ID = "type-2";

function buildItem({ status, reservationId, grossAmount = "0.00" }) {
    const commissionByGross = {
        "0.00": "0.00",
        "50.00": "5.00",
        "100.00": "10.00",
        "250.00": "25.00",
    };
    return {
        reservationId,
        status,
        grossAmount,
        platformCommission: commissionByGross[grossAmount],
        serviceFee: commissionByGross[grossAmount],
        room: {
            roomTypeId: ROOM_TYPE_ID,
            unitId: UNIT_ID,
            unit: { hotelId: HOTEL_ID },
        },
    };
}

function buildInputs(overrides = {}) {
    return {
        date: DATE,
        hotels: [{ id: HOTEL_ID }],
        roomTypes: [
            { id: ROOM_TYPE_ID, hotelId: HOTEL_ID },
            { id: OTHER_ROOM_TYPE_ID, hotelId: HOTEL_ID },
        ],
        units: [
            {
                id: UNIT_ID,
                hotelId: HOTEL_ID,
                blocks: [],
                rooms: [
                    {
                        id: "room-1",
                        roomTypeId: ROOM_TYPE_ID,
                        blocks: [
                            {
                                startAt: new Date("2026-12-08T03:00:00.000Z"),
                                endAt: new Date("2026-12-09T03:00:00.000Z"),
                            },
                        ],
                    },
                    { id: "room-2", roomTypeId: ROOM_TYPE_ID, blocks: [] },
                    {
                        id: "room-3",
                        roomTypeId: OTHER_ROOM_TYPE_ID,
                        blocks: [],
                    },
                ],
            },
        ],
        reservationItems: [
            buildItem({
                status: RESERVATION_ROOM_STATUSES.CONFIRMED,
                reservationId: "reservation-1",
                grossAmount: "100.00",
            }),
            buildItem({
                status: RESERVATION_ROOM_STATUSES.COMPLETED,
                reservationId: "reservation-1",
                grossAmount: "50.00",
            }),
            buildItem({
                status: RESERVATION_ROOM_STATUSES.CANCELLED,
                reservationId: "reservation-2",
                grossAmount: "250.00",
            }),
            buildItem({
                status: RESERVATION_ROOM_STATUSES.NO_SHOW,
                reservationId: "reservation-3",
            }),
        ],
        soldNights: [
            {
                reservationRoom: {
                    status: RESERVATION_ROOM_STATUSES.CONFIRMED,
                    room: {
                        unitId: UNIT_ID,
                        roomTypeId: ROOM_TYPE_ID,
                        unit: { hotelId: HOTEL_ID },
                    },
                },
            },
        ],
        refunds: [
            {
                amount: "12.50",
                reservationRoom: {
                    room: {
                        unitId: UNIT_ID,
                        roomTypeId: ROOM_TYPE_ID,
                        unit: { hotelId: HOTEL_ID },
                    },
                },
            },
        ],
        ...overrides,
    };
}

describe("daily metric rules", () => {
    it("builds the documented scope keys and requires a hotel for child scopes", () => {
        expect(buildMetricScopeKey({})).toBe("platform");
        expect(buildMetricScopeKey({ hotelId: HOTEL_ID })).toBe(
            `hotel:${HOTEL_ID}`,
        );
        expect(
            buildMetricScopeKey({ hotelId: HOTEL_ID, unitId: UNIT_ID }),
        ).toBe(`hotel:${HOTEL_ID}|unit:${UNIT_ID}`);
        expect(
            buildMetricScopeKey({
                hotelId: HOTEL_ID,
                roomTypeId: ROOM_TYPE_ID,
            }),
        ).toBe(`hotel:${HOTEL_ID}|type:${ROOM_TYPE_ID}`);
        expect(
            buildMetricScopeKey({
                hotelId: HOTEL_ID,
                unitId: UNIT_ID,
                roomTypeId: ROOM_TYPE_ID,
            }),
        ).toBe(`hotel:${HOTEL_ID}|unit:${UNIT_ID}|type:${ROOM_TYPE_ID}`);
        expect(() => buildMetricScopeKey({ unitId: UNIT_ID })).toThrow(
            "A hotel is required",
        );
    });

    it("aggregates item snapshots, status counts, refunds, occupancy, and all scopes", () => {
        const metrics = buildDailyMetricRows(buildInputs());
        const global = metrics.find(({ scopeKey }) => scopeKey === "platform");
        const hotel = metrics.find(
            ({ scopeKey }) => scopeKey === `hotel:${HOTEL_ID}`,
        );
        const unitType = metrics.find(
            ({ scopeKey }) =>
                scopeKey ===
                `hotel:${HOTEL_ID}|unit:${UNIT_ID}|type:${ROOM_TYPE_ID}`,
        );
        const otherType = metrics.find(
            ({ scopeKey }) =>
                scopeKey === `hotel:${HOTEL_ID}|type:${OTHER_ROOM_TYPE_ID}`,
        );

        expect(metrics).toHaveLength(7);
        const expected = {
            date: DATE,
            grossRevenue: "150.00",
            netRevenue: "135.00",
            platformCommission: "15.00",
            serviceFeeRevenue: "15.00",
            refundsAmount: "12.50",
            reservationsCount: 1,
            cancellationsCount: 1,
            noShowCount: 1,
            completedStays: 1,
            occupancyRate: "50.00",
        };
        expect(global).toMatchObject(expected);
        expect(hotel).toMatchObject(expected);
        expect(unitType).toMatchObject({
            ...expected,
            occupancyRate: "100.00",
        });
        expect(otherType).toMatchObject({
            grossRevenue: "0.00",
            reservationsCount: 0,
            occupancyRate: "0.00",
        });
    });

    it("creates zero metrics for a day without activity", () => {
        const metrics = buildDailyMetricRows(
            buildInputs({ reservationItems: [], soldNights: [], refunds: [] }),
        );

        expect(metrics).toHaveLength(7);
        expect(metrics.every((metric) => metric.grossRevenue === "0.00")).toBe(
            true,
        );
        expect(metrics.every((metric) => metric.occupancyRate === "0.00")).toBe(
            true,
        );
    });
});
