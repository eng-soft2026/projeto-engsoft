import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    buildManagerReservationHref,
    buildManagerReservationsHref,
    MANAGER_RESERVATIONS_PATH,
    readManagerReservationQuery,
    resolveSelectedHotelId,
    scopeFiltersToOptions,
} from "../../../src/modules/reservations/manager-reservation-filters.js";

const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_HOTEL_ID = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";
const HOTELS = Object.freeze([{ id: HOTEL_ID }, { id: OTHER_HOTEL_ID }]);

describe("readManagerReservationQuery", () => {
    it("returns no filters and the first page for an empty query", () => {
        expect(readManagerReservationQuery()).toEqual({
            filters: {},
            page: 1,
            pageSize: 20,
            periodError: undefined,
        });
    });

    it("keeps trimmed valid filters, the period and the page", () => {
        const result = readManagerReservationQuery({
            hotelId: ` ${HOTEL_ID} `,
            unitId: UNIT_ID,
            status: RESERVATION_STATUSES.CONFIRMED,
            from: "2026-12-01",
            to: "2026-12-15",
            page: "3",
        });

        expect(result).toEqual({
            filters: {
                hotelId: HOTEL_ID,
                unitId: UNIT_ID,
                status: RESERVATION_STATUSES.CONFIRMED,
                from: "2026-12-01",
                to: "2026-12-15",
            },
            page: 3,
            pageSize: 20,
            periodError: undefined,
        });
    });

    it("drops invalid identifiers, an unknown status and an invalid page", () => {
        const result = readManagerReservationQuery({
            hotelId: "invalid",
            unitId: "invalid",
            status: "EXPIRED",
            page: "zero",
        });

        expect(result.filters).toEqual({});
        expect(result.page).toBe(1);
    });

    it("drops an incomplete period and reports the error", () => {
        const result = readManagerReservationQuery({ from: "2026-12-01" });

        expect(result.filters).toEqual({});
        expect(result.periodError).toBe(
            "Informe as datas inicial e final do período.",
        );
    });

    it("drops a period that ends before it starts", () => {
        const result = readManagerReservationQuery({
            from: "2026-12-10",
            to: "2026-12-01",
        });

        expect(result.filters).toEqual({});
        expect(result.periodError).toBe(
            "A data final deve ser posterior à data inicial.",
        );
    });
});

describe("resolveSelectedHotelId", () => {
    it("keeps a managed hotel", () => {
        expect(resolveSelectedHotelId(OTHER_HOTEL_ID, HOTELS)).toBe(
            OTHER_HOTEL_ID,
        );
    });

    it("falls back to the first hotel when none or an unknown one is given", () => {
        expect(resolveSelectedHotelId(undefined, HOTELS)).toBe(HOTEL_ID);
        expect(resolveSelectedHotelId(UNIT_ID, HOTELS)).toBe(HOTEL_ID);
    });

    it("returns undefined without hotels", () => {
        expect(resolveSelectedHotelId(HOTEL_ID, [])).toBeUndefined();
    });
});

describe("scopeFiltersToOptions", () => {
    it("selects the hotel and keeps a unit of that hotel", () => {
        const filters = {
            hotelId: OTHER_HOTEL_ID,
            unitId: UNIT_ID,
            status: RESERVATION_STATUSES.CANCELLED,
        };

        expect(
            scopeFiltersToOptions(filters, {
                hotels: HOTELS,
                units: [{ id: UNIT_ID }],
            }),
        ).toEqual(filters);
    });

    it("drops a unit that is not of the selected hotel", () => {
        expect(
            scopeFiltersToOptions(
                { unitId: UNIT_ID, from: "2026-12-01", to: "2026-12-02" },
                { hotels: HOTELS, units: [] },
            ),
        ).toEqual({ hotelId: HOTEL_ID, from: "2026-12-01", to: "2026-12-02" });
    });

    it("returns no filters without hotels", () => {
        expect(
            scopeFiltersToOptions(
                { status: RESERVATION_STATUSES.CONFIRMED },
                {},
            ),
        ).toEqual({});
    });
});

describe("manager reservation links", () => {
    it("builds the list link with filters and page", () => {
        expect(
            buildManagerReservationsHref(
                {
                    hotelId: HOTEL_ID,
                    status: RESERVATION_STATUSES.CONFIRMED,
                    from: "2026-12-01",
                    to: "2026-12-02",
                },
                2,
            ),
        ).toBe(
            `${MANAGER_RESERVATIONS_PATH}?hotelId=${HOTEL_ID}&status=CONFIRMED&from=2026-12-01&to=2026-12-02&page=2`,
        );
    });

    it("builds the bare list link for the first page without filters", () => {
        expect(buildManagerReservationsHref()).toBe(MANAGER_RESERVATIONS_PATH);
    });

    it("builds the detail link", () => {
        expect(buildManagerReservationHref("reservation-1")).toBe(
            "/manager/reservations/reservation-1",
        );
    });
});
