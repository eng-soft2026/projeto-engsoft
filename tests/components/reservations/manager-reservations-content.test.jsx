import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { logger } from "../../../src/lib/logger.js";
import {
    CREATE_HOTEL_HREF,
    MANAGER_RESERVATIONS_ERROR_MESSAGE,
    ManagerReservationsContent,
} from "../../../src/modules/reservations/components/manager-reservations-content.jsx";

vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: { listUnits: vi.fn() },
}));
vi.mock("../../../src/services/reservation-service.js", () => ({
    reservationService: { listHotelReservations: vi.fn() },
}));

const NOW = new Date("2026-12-06T15:00:00.000Z");
const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    name: "Pousada Serra Azul",
});
const OTHER_HOTEL = Object.freeze({
    id: "22222222-2222-4222-8222-222222222222",
    name: "Hotel Mar Aberto",
});
const UNIT = Object.freeze({
    id: "33333333-3333-4333-8333-333333333333",
    name: "Unidade Centro",
});
const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: 100 });

const SUMMARY = Object.freeze({
    id: "reservation-1",
    code: "ABCD2345",
    status: RESERVATION_STATUSES.CONFIRMED,
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    holdExpiresAt: null,
    totalAmount: "1320.00",
    roomCount: 2,
    unit: { id: UNIT.id, name: UNIT.name },
    hotel: { id: HOTEL.id, name: HOTEL.name },
    createdAt: "2026-12-01T12:00:00.000Z",
});

function buildQuery(overrides = {}) {
    return { filters: {}, page: 1, pageSize: 20, ...overrides };
}

function createServices({
    hotels = [HOTEL, OTHER_HOTEL],
    items = [SUMMARY],
    total = items.length,
} = {}) {
    return {
        hotelService: {
            listManagedHotels: vi.fn().mockResolvedValue({ items: hotels }),
        },
        unitService: {
            listUnits: vi.fn().mockResolvedValue({ items: [UNIT] }),
        },
        reservationService: {
            listHotelReservations: vi
                .fn()
                .mockResolvedValue({ items, page: 1, pageSize: 20, total }),
        },
    };
}

async function renderContent({ query = buildQuery(), services }) {
    render(
        await ManagerReservationsContent({
            manager: MANAGER,
            query,
            now: NOW,
            ...services,
        }),
    );
}

describe("ManagerReservationsContent", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("lists the reservations of the first hotel by default", async () => {
        const services = createServices();

        await renderContent({ services });

        expect(services.hotelService.listManagedHotels).toHaveBeenCalledWith(
            MANAGER,
            ALL_ITEMS_PAGE,
        );
        expect(services.unitService.listUnits).toHaveBeenCalledWith(
            MANAGER,
            HOTEL.id,
            ALL_ITEMS_PAGE,
        );
        expect(
            services.reservationService.listHotelReservations,
        ).toHaveBeenCalledWith(MANAGER, HOTEL.id, { page: 1, pageSize: 20 });
        expect(screen.getByLabelText("Hotel")).toHaveValue(HOTEL.id);
        const item = screen.getByRole("listitem");
        expect(
            within(item).getByRole("link", { name: "Reserva ABCD2345" }),
        ).toHaveAttribute("href", "/manager/reservations/reservation-1");
        expect(within(item).getByText(/Unidade Centro/)).toHaveTextContent(
            "Unidade Centro · 10/12/2026 a 12/12/2026 · 2 quartos",
        );
        expect(within(item).getByText("Confirmada")).toBeInTheDocument();
        expect(within(item).getByText(/1\.320,00/)).toBeInTheDocument();
        expect(screen.getByText("1 reserva encontrada")).toBeInTheDocument();
    });

    it("passes the hotel, unit, status and period filters to the query", async () => {
        const services = createServices();
        const filters = {
            hotelId: OTHER_HOTEL.id,
            unitId: UNIT.id,
            status: RESERVATION_STATUSES.CANCELLED,
            from: "2026-12-01",
            to: "2026-12-15",
        };

        await renderContent({
            query: buildQuery({ filters, page: 2 }),
            services,
        });

        expect(services.unitService.listUnits).toHaveBeenCalledWith(
            MANAGER,
            OTHER_HOTEL.id,
            ALL_ITEMS_PAGE,
        );
        expect(
            services.reservationService.listHotelReservations,
        ).toHaveBeenCalledWith(MANAGER, OTHER_HOTEL.id, {
            page: 2,
            pageSize: 20,
            unitId: UNIT.id,
            status: RESERVATION_STATUSES.CANCELLED,
            from: "2026-12-01",
            to: "2026-12-15",
        });
        expect(screen.getByLabelText("Hotel")).toHaveValue(OTHER_HOTEL.id);
        expect(screen.getByLabelText("Unidade")).toHaveValue(UNIT.id);
        expect(screen.getByLabelText("Status")).toHaveValue(
            RESERVATION_STATUSES.CANCELLED,
        );
        expect(screen.getByLabelText("De (check-in)")).toHaveValue(
            "2026-12-01",
        );
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue(
            "2026-12-15",
        );
    });

    it("ignores a hotel the manager does not manage and a unit of another hotel", async () => {
        const services = createServices({ hotels: [HOTEL] });
        services.unitService.listUnits.mockResolvedValue({ items: [] });

        await renderContent({
            query: buildQuery({
                filters: { hotelId: OTHER_HOTEL.id, unitId: UNIT.id },
            }),
            services,
        });

        expect(
            services.reservationService.listHotelReservations,
        ).toHaveBeenCalledWith(MANAGER, HOTEL.id, { page: 1, pageSize: 20 });
    });

    it("shows the period error next to the end date", async () => {
        const services = createServices();

        await renderContent({
            query: buildQuery({
                periodError: "Informe as datas inicial e final do período.",
            }),
            services,
        });

        expect(
            screen.getByText("Informe as datas inicial e final do período."),
        ).toBeInTheDocument();
    });

    it("paginates keeping the filters in the links", async () => {
        const services = createServices({ total: 45 });
        const filters = {
            hotelId: HOTEL.id,
            status: RESERVATION_STATUSES.CONFIRMED,
        };

        await renderContent({
            query: buildQuery({ filters, page: 2 }),
            services,
        });

        expect(screen.getByText("45 reservas encontradas")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute(
            "href",
            `/manager/reservations?hotelId=${HOTEL.id}&status=CONFIRMED&page=3`,
        );
        expect(
            screen.getByRole("link", { name: "Página anterior" }),
        ).toHaveAttribute(
            "href",
            `/manager/reservations?hotelId=${HOTEL.id}&status=CONFIRMED`,
        );
    });

    it("shows an empty state when no reservation matches", async () => {
        const services = createServices({ items: [] });

        await renderContent({ services });

        expect(
            screen.getByText("Nenhuma reserva encontrada"),
        ).toBeInTheDocument();
    });

    it("invites the manager to create a hotel when there is none", async () => {
        const services = createServices({ hotels: [] });

        await renderContent({ services });

        expect(screen.getByText("Nenhum hotel cadastrado")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Criar hotel" }),
        ).toHaveAttribute("href", CREATE_HOTEL_HREF);
        expect(services.unitService.listUnits).not.toHaveBeenCalled();
        expect(
            services.reservationService.listHotelReservations,
        ).not.toHaveBeenCalled();
    });

    it("logs and shows an error message when loading fails", async () => {
        const services = createServices();
        services.reservationService.listHotelReservations.mockRejectedValue(
            new Error("database down"),
        );
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

        await renderContent({ services });

        expect(
            screen.getByText(MANAGER_RESERVATIONS_ERROR_MESSAGE),
        ).toBeInTheDocument();
        expect(errorSpy).toHaveBeenCalledWith(
            "Manager reservations failed to load",
            expect.objectContaining({ error: expect.any(Object) }),
        );
    });
});
