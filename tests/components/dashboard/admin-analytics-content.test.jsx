import { describe, expect, it, vi } from "vitest";
import { AdminAnalyticsContent } from "../../../src/modules/dashboard/components/admin-analytics-content.jsx";
import { AdminAnalyticsFilterForm } from "../../../src/modules/dashboard/components/admin-analytics-filter-form.jsx";
import { AdminAnalyticsView } from "../../../src/modules/dashboard/components/admin-analytics-view.jsx";

const ADMIN = { id: "admin-1", role: "ADMIN" };
const ANALYTICS = {
    period: { from: "2026-12-01", to: "2027-01-01" },
    global: {},
    byHotel: [],
};

describe("AdminAnalyticsContent", () => {
    it("loads the requested period and renders its filter and charts", async () => {
        const analyticsService = {
            getAnalytics: vi.fn().mockResolvedValue(ANALYTICS),
        };

        const element = await AdminAnalyticsContent({
            admin: ADMIN,
            filters: { from: "2026-12-01", to: "2027-01-01" },
            analyticsService,
        });

        expect(analyticsService.getAnalytics).toHaveBeenCalledWith(ADMIN, {
            from: "2026-12-01",
            to: "2027-01-01",
        });
        expect(element.props.children[0].type).toBe(AdminAnalyticsFilterForm);
        expect(element.props.children[1].type).toBe(AdminAnalyticsView);
    });
});
