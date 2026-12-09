import { describe, expect, it, vi } from "vitest";
import {
    MANAGER_FINANCE_ERROR_MESSAGE,
    ManagerFinanceContent,
} from "../../../src/modules/dashboard/components/manager-finance-content.jsx";

const MANAGER = { id: "manager-1", role: "MANAGER" };
const HOTEL = { id: "hotel-1", name: "Hotel Mar" };
const DASHBOARD = {
    period: { from: "2026-12-01", to: "2027-01-01" },
    revenue: {
        grossAmount: "1000.00",
        platformCommission: "100.00",
        netAmount: "900.00",
    },
};

describe("ManagerFinanceContent", () => {
    it("loads managed hotels and uses the selected hotel and period", async () => {
        const hotelService = {
            listManagedHotels: vi.fn().mockResolvedValue({ items: [HOTEL] }),
        };
        const managerDashboardService = {
            getDashboard: vi.fn().mockResolvedValue(DASHBOARD),
        };

        const element = await ManagerFinanceContent({
            manager: MANAGER,
            filters: {
                hotelId: HOTEL.id,
                from: "2026-12-01",
                to: "2027-01-01",
            },
            hotelService,
            managerDashboardService,
        });

        expect(hotelService.listManagedHotels).toHaveBeenCalledWith(MANAGER, {
            page: 1,
            pageSize: 100,
        });
        expect(managerDashboardService.getDashboard).toHaveBeenCalledWith(
            MANAGER,
            {
                hotelId: HOTEL.id,
                from: "2026-12-01",
                to: "2027-01-01",
            },
        );
        expect(element.props.children[0].props.period).toEqual(
            DASHBOARD.period,
        );
    });

    it("drops a hotel outside the manager's managed list", async () => {
        const managerDashboardService = {
            getDashboard: vi.fn().mockResolvedValue(DASHBOARD),
        };
        await ManagerFinanceContent({
            manager: MANAGER,
            filters: { hotelId: "foreign-hotel" },
            hotelService: {
                listManagedHotels: vi
                    .fn()
                    .mockResolvedValue({ items: [HOTEL] }),
            },
            managerDashboardService,
        });

        expect(managerDashboardService.getDashboard).toHaveBeenCalledWith(
            MANAGER,
            {},
        );
    });

    it("shows an error message when loading analytics fails", async () => {
        const element = await ManagerFinanceContent({
            manager: MANAGER,
            hotelService: {
                listManagedHotels: vi
                    .fn()
                    .mockRejectedValue(new Error("failure")),
            },
        });
        expect(element.props.message).toBe(MANAGER_FINANCE_ERROR_MESSAGE);
    });
});
