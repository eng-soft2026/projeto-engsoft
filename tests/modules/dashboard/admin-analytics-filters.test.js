import { describe, expect, it } from "vitest";
import { readAdminAnalyticsQuery } from "../../../src/modules/dashboard/admin-analytics-filters.js";

describe("readAdminAnalyticsQuery", () => {
    it("keeps the selected date range", () => {
        expect(
            readAdminAnalyticsQuery({
                from: "2026-12-01",
                to: "2027-01-01",
            }),
        ).toEqual({
            filters: { from: "2026-12-01", to: "2027-01-01" },
        });
    });

    it("drops an invalid date range and returns its validation message", () => {
        expect(
            readAdminAnalyticsQuery({ from: "2026-12-10", to: "2026-12-01" }),
        ).toMatchObject({ filters: {}, periodError: expect.any(String) });
    });

    it("does not forward unrelated or malformed scope filters", () => {
        expect(
            readAdminAnalyticsQuery({
                from: "2026-12-01",
                to: "2027-01-01",
                hotelId: "hotel-1",
                unitId: ["unit-1"],
            }),
        ).toEqual({
            filters: { from: "2026-12-01", to: "2027-01-01" },
        });
    });

    it("ignores non-text date query values", () => {
        expect(
            readAdminAnalyticsQuery({
                from: ["2026-12-01"],
                to: ["2027-01-01"],
            }),
        ).toEqual({ filters: { from: undefined, to: undefined } });
    });
});
