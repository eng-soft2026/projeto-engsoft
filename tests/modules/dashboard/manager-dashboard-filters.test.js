import { describe, expect, it } from "vitest";
import {
    readManagerDashboardQuery,
    restrictFiltersToOptions,
} from "../../../src/modules/dashboard/manager-dashboard-filters.js";

const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_HOTEL_ID = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";
const ROOM_TYPE_ID = "44444444-4444-4444-8444-444444444444";

describe("readManagerDashboardQuery", () => {
    it("returns no filters for an empty query", () => {
        expect(readManagerDashboardQuery()).toEqual({
            filters: {},
            periodError: undefined,
        });
    });

    it("keeps trimmed valid identifiers and a valid period", () => {
        const result = readManagerDashboardQuery({
            hotelId: ` ${HOTEL_ID} `,
            unitId: UNIT_ID,
            roomTypeId: ROOM_TYPE_ID,
            from: "2026-12-01",
            to: "2027-01-01",
        });

        expect(result).toEqual({
            filters: {
                hotelId: HOTEL_ID,
                unitId: UNIT_ID,
                roomTypeId: ROOM_TYPE_ID,
                from: "2026-12-01",
                to: "2027-01-01",
            },
            periodError: undefined,
        });
    });

    it("drops invalid identifiers and blank or non-string values", () => {
        const { filters } = readManagerDashboardQuery({
            hotelId: "not-a-uuid",
            unitId: "   ",
            roomTypeId: [ROOM_TYPE_ID],
        });

        expect(filters).toEqual({});
    });

    it.each([
        [
            { from: "2026-12-01" },
            "Informe as datas inicial e final do período.",
        ],
        [
            { from: "2026-12-10", to: "2026-12-01" },
            "A data final deve ser posterior à data inicial.",
        ],
        [
            { from: "2026-02-30", to: "2026-03-01" },
            "Data inicial do período inválida. Use o formato AAAA-MM-DD.",
        ],
        [
            { from: "2026-01-01", to: "2027-02-01" },
            "O período deve ter no máximo 366 dias.",
        ],
    ])("drops an invalid period %j and reports why", (query, periodError) => {
        const result = readManagerDashboardQuery({
            hotelId: HOTEL_ID,
            ...query,
        });

        expect(result).toEqual({
            filters: { hotelId: HOTEL_ID },
            periodError,
        });
    });
});

describe("restrictFiltersToOptions", () => {
    const options = {
        hotels: [{ id: HOTEL_ID }],
        units: [{ id: UNIT_ID }],
        roomTypes: [{ id: ROOM_TYPE_ID }],
    };
    const period = { from: "2026-12-01", to: "2027-01-01" };

    it("keeps filters that belong to the loaded options", () => {
        const filters = {
            hotelId: HOTEL_ID,
            unitId: UNIT_ID,
            roomTypeId: ROOM_TYPE_ID,
            ...period,
        };

        expect(restrictFiltersToOptions(filters, options)).toEqual(filters);
    });

    it("drops the unit and room type when no hotel is selected", () => {
        expect(
            restrictFiltersToOptions(
                { unitId: UNIT_ID, roomTypeId: ROOM_TYPE_ID, ...period },
                options,
            ),
        ).toEqual(period);
    });

    it("drops a hotel the manager does not manage with its dependents", () => {
        expect(
            restrictFiltersToOptions(
                { hotelId: OTHER_HOTEL_ID, unitId: UNIT_ID, ...period },
                options,
            ),
        ).toEqual(period);
    });

    it("drops a unit or room type of another hotel", () => {
        expect(
            restrictFiltersToOptions(
                {
                    hotelId: HOTEL_ID,
                    unitId: OTHER_HOTEL_ID,
                    roomTypeId: OTHER_HOTEL_ID,
                },
                options,
            ),
        ).toEqual({ hotelId: HOTEL_ID });
    });
});
