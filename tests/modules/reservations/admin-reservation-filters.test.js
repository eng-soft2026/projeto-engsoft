import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    buildAdminReservationHref,
    buildAdminReservationsHref,
    readAdminReservationQuery,
} from "../../../src/modules/reservations/admin-reservation-filters.js";

describe("admin reservation filters", () => {
    it("reads the status, an upper-cased code and the page", () => {
        expect(
            readAdminReservationQuery({
                status: "CONFIRMED",
                code: " abcd23 ",
                page: "2",
            }),
        ).toEqual({
            status: RESERVATION_STATUSES.CONFIRMED,
            code: "ABCD23",
            page: 2,
            pageSize: 20,
        });
    });

    it("drops an unknown status, an invalid code and an invalid page", () => {
        expect(
            readAdminReservationQuery({
                status: "ARCHIVED",
                code: "ABC-01",
                page: "-1",
            }),
        ).toEqual({
            status: undefined,
            code: undefined,
            page: 1,
            pageSize: 20,
        });
        expect(readAdminReservationQuery({ code: "ABCDEFGHJ" }).code).toBe(
            undefined,
        );
        expect(readAdminReservationQuery()).toEqual({
            status: undefined,
            code: undefined,
            page: 1,
            pageSize: 20,
        });
    });

    it("builds the list and detail hrefs", () => {
        expect(buildAdminReservationsHref()).toBe("/admin/reservations");
        expect(
            buildAdminReservationsHref(
                { status: RESERVATION_STATUSES.CANCELLED, code: "ABCD2345" },
                3,
            ),
        ).toBe("/admin/reservations?status=CANCELLED&code=ABCD2345&page=3");
        expect(buildAdminReservationHref("reservation-1")).toBe(
            "/admin/reservations/reservation-1",
        );
    });
});
