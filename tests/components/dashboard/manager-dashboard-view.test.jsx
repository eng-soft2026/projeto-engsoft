import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    ManagerDashboardView,
    formatManagerDashboardPeriod,
} from "../../../src/modules/dashboard/components/manager-dashboard-view.jsx";

function buildDashboard(overrides = {}) {
    return {
        period: { from: "2026-12-01", to: "2027-01-01" },
        reservations: {
            count: 8,
            cancellations: 2,
            noShows: 1,
            pendingPayments: 3,
            checkInsToday: 4,
        },
        revenue: {
            grossAmount: "12345.60",
            platformCommission: "1234.56",
            netAmount: "11111.04",
            averageTicket: "1543.20",
        },
        occupancy: { soldNights: 45, availableNights: 120, rate: "37.50" },
        topRooms: [
            {
                roomId: "room-1",
                number: "101",
                roomTypeName: "Suíte",
                unitId: "unit-1",
                unitName: "Unidade Centro",
                reservations: 5,
            },
            {
                roomId: "room-2",
                number: "102",
                roomTypeName: "Standard",
                unitId: "unit-1",
                unitName: "Unidade Centro",
                reservations: 1,
            },
        ],
        overbooking: { alerts: [] },
        ...overrides,
    };
}

function getCard(label) {
    const indicators = screen.getByRole("list", {
        name: "Indicadores dos hotéis",
    });
    return within(indicators).getByText(label).closest("li");
}

describe("ManagerDashboardView", () => {
    it("renders each indicator card with its formatted value", () => {
        render(<ManagerDashboardView dashboard={buildDashboard()} />);

        const expected = [
            ["Check-ins hoje", "4"],
            ["Ocupação", "37,50%"],
            ["Pagamentos pendentes", "3"],
            ["Reservas", "8"],
            ["Cancelamentos", "2"],
            ["No-shows", "1"],
            ["Receita bruta", "R$ 12.345,60"],
            ["Receita líquida", "R$ 11.111,04"],
            ["Ticket médio", "R$ 1.543,20"],
        ];
        for (const [label, value] of expected) {
            expect(getCard(label)).toHaveTextContent(value);
        }
        expect(getCard("Ocupação")).toHaveTextContent(
            "45 de 120 noites vendidas",
        );
        expect(getCard("Receita bruta")).toHaveTextContent(
            "Comissão da plataforma: R$ 1.234,56",
        );
    });

    it("shows the period as the nights it covers", () => {
        render(<ManagerDashboardView dashboard={buildDashboard()} />);

        expect(
            screen.getByText("Noites de 01/12/2026 a 31/12/2026"),
        ).toBeInTheDocument();
    });

    it("lists the most booked rooms", () => {
        render(<ManagerDashboardView dashboard={buildDashboard()} />);

        const items = screen
            .getAllByRole("listitem")
            .filter((item) => item.textContent.startsWith("Quarto"));
        expect(items.map((item) => item.textContent)).toEqual([
            "Quarto 101 · Suíte · Unidade Centro5 reservas",
            "Quarto 102 · Standard · Unidade Centro1 reserva",
        ]);
    });

    it("renders zeroed cards and an empty room list without reservations", () => {
        render(
            <ManagerDashboardView
                dashboard={buildDashboard({
                    reservations: {
                        count: 0,
                        cancellations: 0,
                        noShows: 0,
                        pendingPayments: 0,
                        checkInsToday: 0,
                    },
                    occupancy: {
                        soldNights: 0,
                        availableNights: 0,
                        rate: "0.00",
                    },
                    topRooms: [],
                })}
            />,
        );

        expect(getCard("Ocupação")).toHaveTextContent("0,00%");
        expect(
            screen.getByText("Nenhuma reserva no período."),
        ).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("alerts units above their physical capacity", () => {
        render(
            <ManagerDashboardView
                dashboard={buildDashboard({
                    overbooking: {
                        alerts: [
                            {
                                unitId: "unit-1",
                                unitName: "Unidade Centro",
                                date: "2026-12-10",
                                occupied: 11,
                                physicalCapacity: 10,
                            },
                        ],
                    },
                })}
            />,
        );

        const alert = screen.getByRole("alert");
        expect(alert).toHaveTextContent("Ocupação acima da capacidade física");
        expect(alert).toHaveTextContent("Unidade Centro · noite de 10/12/2026");
        expect(alert).toHaveTextContent("11 ocupados / 10 físicos");
    });
});

describe("formatManagerDashboardPeriod", () => {
    it("ends on the night before the check-out date across years", () => {
        expect(
            formatManagerDashboardPeriod({
                from: "2026-12-28",
                to: "2027-01-01",
            }),
        ).toBe("Noites de 28/12/2026 a 31/12/2026");
    });
});
