import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { logger } from "../../../src/lib/logger.js";
import {
    CREATE_HOTEL_HREF,
    MANAGER_DASHBOARD_ERROR_MESSAGE,
    ManagerDashboardContent,
    ManagerDashboardLoading,
} from "../../../src/modules/dashboard/components/manager-dashboard-content.jsx";

vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: { listUnits: vi.fn() },
}));
vi.mock("../../../src/services/room-type-service.js", () => ({
    roomTypeService: { listRoomTypes: vi.fn() },
}));
vi.mock("../../../src/services/manager-dashboard-service.js", () => ({
    managerDashboardService: { getDashboard: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    name: "Pousada Serra Azul",
});
const OTHER_ID = "22222222-2222-4222-8222-222222222222";
const UNIT = Object.freeze({
    id: "33333333-3333-4333-8333-333333333333",
    name: "Unidade Centro",
});
const ROOM_TYPE = Object.freeze({
    id: "44444444-4444-4444-8444-444444444444",
    name: "Suíte",
    isActive: true,
});
const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: 100 });

const DASHBOARD = Object.freeze({
    period: { from: "2026-12-01", to: "2027-01-01" },
    reservations: {
        count: 0,
        cancellations: 0,
        noShows: 0,
        pendingPayments: 0,
        checkInsToday: 0,
    },
    revenue: {
        grossAmount: "0.00",
        platformCommission: "0.00",
        netAmount: "0.00",
        averageTicket: "0.00",
    },
    occupancy: { soldNights: 0, availableNights: 0, rate: "0.00" },
    topRooms: [],
    overbooking: { alerts: [] },
});

function createServices({ hotels = [HOTEL], dashboard = DASHBOARD } = {}) {
    return {
        hotelService: {
            listManagedHotels: vi.fn().mockResolvedValue({ items: hotels }),
        },
        unitService: {
            listUnits: vi.fn().mockResolvedValue({ items: [UNIT] }),
        },
        roomTypeService: {
            listRoomTypes: vi.fn().mockResolvedValue({ items: [ROOM_TYPE] }),
        },
        managerDashboardService: {
            getDashboard: vi.fn().mockResolvedValue(dashboard),
        },
    };
}

describe("ManagerDashboardContent", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("loads every managed hotel and queries the dashboard without filters", async () => {
        const services = createServices();

        render(
            await ManagerDashboardContent({ manager: MANAGER, ...services }),
        );

        expect(services.hotelService.listManagedHotels).toHaveBeenCalledWith(
            MANAGER,
            ALL_ITEMS_PAGE,
        );
        expect(services.unitService.listUnits).not.toHaveBeenCalled();
        expect(services.roomTypeService.listRoomTypes).not.toHaveBeenCalled();
        expect(
            services.managerDashboardService.getDashboard,
        ).toHaveBeenCalledWith(MANAGER, {});
        expect(screen.getByLabelText("Unidade")).toBeDisabled();
        expect(screen.getByLabelText("Tipo de acomodação")).toBeDisabled();
        expect(screen.getByLabelText("De (check-in)")).toHaveValue(
            "2026-12-01",
        );
        expect(
            screen.getByRole("list", { name: "Indicadores dos hotéis" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Nenhuma reserva no período."),
        ).toBeInTheDocument();
    });

    it("passes the hotel, unit, room type and period filters to the query", async () => {
        const services = createServices();
        const filters = {
            hotelId: HOTEL.id,
            unitId: UNIT.id,
            roomTypeId: ROOM_TYPE.id,
            from: "2026-11-01",
            to: "2026-11-15",
        };

        render(
            await ManagerDashboardContent({
                manager: MANAGER,
                filters,
                ...services,
            }),
        );

        expect(services.unitService.listUnits).toHaveBeenCalledWith(
            MANAGER,
            HOTEL.id,
            ALL_ITEMS_PAGE,
        );
        expect(services.roomTypeService.listRoomTypes).toHaveBeenCalledWith(
            MANAGER,
            HOTEL.id,
            ALL_ITEMS_PAGE,
        );
        expect(
            services.managerDashboardService.getDashboard,
        ).toHaveBeenCalledWith(MANAGER, filters);
        expect(screen.getByLabelText("Hotel")).toHaveValue(HOTEL.id);
        expect(screen.getByLabelText("Unidade")).toHaveValue(UNIT.id);
        expect(screen.getByLabelText("Tipo de acomodação")).toHaveValue(
            ROOM_TYPE.id,
        );
    });

    it("ignores a hotel, unit or room type outside the manager's hotels", async () => {
        const services = createServices();

        await ManagerDashboardContent({
            manager: MANAGER,
            filters: { hotelId: OTHER_ID, unitId: UNIT.id },
            ...services,
        });
        await ManagerDashboardContent({
            manager: MANAGER,
            filters: { hotelId: HOTEL.id, unitId: OTHER_ID },
            ...services,
        });

        expect(
            services.managerDashboardService.getDashboard,
        ).toHaveBeenNthCalledWith(1, MANAGER, {});
        expect(
            services.managerDashboardService.getDashboard,
        ).toHaveBeenNthCalledWith(2, MANAGER, { hotelId: HOTEL.id });
    });

    it("shows the period error next to the dates", async () => {
        render(
            await ManagerDashboardContent({
                manager: MANAGER,
                periodError: "Informe as datas inicial e final do período.",
                ...createServices(),
            }),
        );

        expect(screen.getByRole("alert")).toHaveTextContent(
            "Informe as datas inicial e final do período.",
        );
    });

    it("invites a manager without hotels to create one", async () => {
        const services = createServices({ hotels: [] });

        render(
            await ManagerDashboardContent({ manager: MANAGER, ...services }),
        );

        expect(screen.getByText("Nenhum hotel cadastrado")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Criar hotel" }),
        ).toHaveAttribute("href", CREATE_HOTEL_HREF);
        expect(
            services.managerDashboardService.getDashboard,
        ).not.toHaveBeenCalled();
    });

    it("logs the failure and renders an error message", async () => {
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
        const services = createServices();
        services.managerDashboardService.getDashboard.mockRejectedValue(
            new Error("db down"),
        );

        render(
            await ManagerDashboardContent({ manager: MANAGER, ...services }),
        );

        expect(screen.getByRole("alert")).toHaveTextContent(
            MANAGER_DASHBOARD_ERROR_MESSAGE,
        );
        expect(errorSpy).toHaveBeenCalledWith(
            "Manager dashboard failed to load",
            expect.objectContaining({
                error: expect.objectContaining({ name: "Error" }),
            }),
        );
    });
});

describe("ManagerDashboardLoading", () => {
    it("announces the loading state", () => {
        render(<ManagerDashboardLoading />);

        expect(screen.getByRole("status")).toHaveTextContent(
            "Carregando indicadores",
        );
    });
});
