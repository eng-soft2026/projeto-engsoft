import { managerDashboardService as defaultManagerDashboardService } from "./manager-dashboard-service.js";

export function createAnalyticsService({
    managerDashboardService = defaultManagerDashboardService,
} = {}) {
    async function getAnalytics(manager, query) {
        const {
            period,
            filters,
            reservations,
            revenue,
            occupancy,
            topRooms,
            reviews,
            overbooking,
        } = await managerDashboardService.getDashboard(manager, query);
        const { count, cancellations, noShows } = reservations;

        return {
            period,
            filters,
            reservations: { count, cancellations, noShows },
            revenue,
            occupancy,
            topRooms,
            reviews,
            overbooking,
        };
    }

    return Object.freeze({ getAnalytics });
}

export const analyticsService = createAnalyticsService();
