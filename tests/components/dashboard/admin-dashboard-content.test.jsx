import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "../../../src/lib/logger.js";
import {
    ADMIN_DASHBOARD_ERROR_MESSAGE,
    AdminDashboardContent,
    AdminDashboardLoading,
} from "../../../src/modules/dashboard/components/admin-dashboard-content.jsx";
import { AdminDashboardView } from "../../../src/modules/dashboard/components/admin-dashboard-view.jsx";

vi.mock("../../../src/services/admin-dashboard-service.js", () => ({
    adminDashboardService: { getDashboard: vi.fn() },
}));

const DASHBOARD = Object.freeze({ users: {}, hotels: {} });

describe("AdminDashboardContent", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("passes the loaded dashboard to the view", async () => {
        const adminDashboardService = {
            getDashboard: vi.fn().mockResolvedValue(DASHBOARD),
        };

        const element = await AdminDashboardContent({ adminDashboardService });

        expect(adminDashboardService.getDashboard).toHaveBeenCalledOnce();
        expect(element.type).toBe(AdminDashboardView);
        expect(element.props.dashboard).toBe(DASHBOARD);
    });

    it("logs the failure and renders an error message", async () => {
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
        const adminDashboardService = {
            getDashboard: vi.fn().mockRejectedValue(new Error("db down")),
        };

        const element = await AdminDashboardContent({ adminDashboardService });
        render(element);

        expect(screen.getByRole("alert")).toHaveTextContent(
            ADMIN_DASHBOARD_ERROR_MESSAGE,
        );
        expect(errorSpy).toHaveBeenCalledWith(
            "Admin dashboard failed to load",
            expect.objectContaining({
                error: expect.objectContaining({ name: "Error" }),
            }),
        );
    });
});

describe("AdminDashboardLoading", () => {
    it("announces the loading state", () => {
        render(<AdminDashboardLoading />);

        expect(screen.getByRole("status")).toHaveTextContent(
            "Carregando indicadores",
        );
    });
});
