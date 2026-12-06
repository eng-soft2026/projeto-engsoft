import { describe, expect, it } from "vitest";
import { buildAvailabilityCalendarHref } from "../../../src/modules/availability/availability-calendar-routes.js";

describe("buildAvailabilityCalendarHref", () => {
    it("links the calendar section without filters", () => {
        expect(buildAvailabilityCalendarHref("hotel-1")).toBe(
            "/manager/hotels/hotel-1/availability",
        );
    });

    it("keeps only the filters that have a value", () => {
        expect(
            buildAvailabilityCalendarHref("hotel-1", {
                unitId: "unit-1",
                month: "2026-12",
            }),
        ).toBe(
            "/manager/hotels/hotel-1/availability?unit=unit-1&month=2026-12",
        );
    });
});
