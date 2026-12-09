import { describe, expect, it, vi } from "vitest";
import { ManagerAnalyticsContent } from "../../../src/modules/dashboard/components/manager-analytics-content.jsx";
import { ManagerDashboardFilterForm } from "../../../src/modules/dashboard/components/manager-dashboard-filter-form.jsx";
import { ManagerAnalyticsView } from "../../../src/modules/dashboard/components/manager-analytics-view.jsx";

const MANAGER = { id: "manager-1", role: "MANAGER" };
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const UNIT_ID = "22222222-2222-4222-8222-222222222222";
const ROOM_TYPE_ID = "33333333-3333-4333-8333-333333333333";
const FOREIGN_HOTEL_ID = "44444444-4444-4444-8444-444444444444";

function createServices() {
    const analytics = {
        period: { from: "2026-12-01", to: "2027-01-01" },
        reservations: { count: 1, cancellations: 0, noShows: 0 },
        revenue: {
            grossAmount: "200.00",
            platformCommission: "20.00",
            netAmount: "180.00",
            averageTicket: "200.00",
        },
        occupancy: { soldNights: 1, availableNights: 10, rate: "10.00" },
        daily: [],
    };
    return {
        hotelService: {
            listManagedHotels: vi.fn().mockResolvedValue({
                items: [{ id: HOTEL_ID, name: "Hotel Central" }],
            }),
        },
        unitService: {
            listUnits: vi.fn().mockResolvedValue({
                items: [{ id: UNIT_ID, name: "Unidade Centro" }],
            }),
        },
        roomTypeService: {
            listRoomTypes: vi.fn().mockResolvedValue({
                items: [{ id: ROOM_TYPE_ID, name: "Suíte" }],
            }),
        },
        analyticsService: {
            getAnalytics: vi.fn().mockResolvedValue(analytics),
        },
    };
}

describe("ManagerAnalyticsContent", () => {
    it("uses the manager's hotels and forwards valid filters to BE-70", async () => {
        const services = createServices();
        const filters = {
            hotelId: HOTEL_ID,
            unitId: UNIT_ID,
            roomTypeId: ROOM_TYPE_ID,
            from: "2026-12-01",
            to: "2027-01-01",
        };

        const element = await ManagerAnalyticsContent({
            manager: MANAGER,
            filters,
            ...services,
        });

        expect(services.hotelService.listManagedHotels).toHaveBeenCalledWith(
            MANAGER,
            { page: 1, pageSize: 100 },
        );
        expect(services.analyticsService.getAnalytics).toHaveBeenCalledWith(
            MANAGER,
            filters,
        );
        expect(element.props.children[0].type).toBe(ManagerDashboardFilterForm);
        expect(element.props.children[1].type).toBe(ManagerAnalyticsView);
    });

    it("drops a hotel outside the manager's scope before querying analytics", async () => {
        const services = createServices();

        await ManagerAnalyticsContent({
            manager: MANAGER,
            filters: {
                hotelId: FOREIGN_HOTEL_ID,
                from: "2026-12-01",
                to: "2027-01-01",
            },
            ...services,
        });

        expect(services.unitService.listUnits).not.toHaveBeenCalled();
        expect(services.roomTypeService.listRoomTypes).not.toHaveBeenCalled();
        expect(services.analyticsService.getAnalytics).toHaveBeenCalledWith(
            MANAGER,
            { from: "2026-12-01", to: "2027-01-01" },
        );
    });
});
