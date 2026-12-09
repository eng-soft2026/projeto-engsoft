import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ManagerAnalyticsView } from "../../../src/modules/dashboard/components/manager-analytics-view.jsx";

vi.mock("recharts", () => ({
    Bar: () => null,
    BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
    Line: () => null,
    LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
    CartesianGrid: () => null,
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
}));

function buildAnalytics(overrides = {}) {
    return {
        period: { from: "2026-12-01", to: "2027-01-01" },
        reservations: { count: 8, cancellations: 2, noShows: 1 },
        revenue: {
            grossAmount: "12345.60",
            platformCommission: "1234.56",
            netAmount: "11111.04",
            averageTicket: "1543.20",
        },
        occupancy: { soldNights: 45, availableNights: 120, rate: "37.50" },
        daily: [
            {
                date: "2026-12-01",
                grossAmount: "12345.60",
                platformCommission: "1234.56",
                netAmount: "11111.04",
                reservationCount: 8,
                averageTicket: "1543.20",
                cancellations: 2,
                noShows: 1,
                soldNights: 45,
                availableNights: 120,
                occupancyRate: "37.50",
            },
        ],
        ...overrides,
    };
}

describe("ManagerAnalyticsView", () => {
    it("labels the charts as daily series and exposes an accessible table", () => {
        render(<ManagerAnalyticsView analytics={buildAnalytics()} />);

        expect(
            screen.getByText("Noites de 01/12/2026 a 31/12/2026"),
        ).toBeInTheDocument();
        expect(screen.getAllByTestId("line-chart")).toHaveLength(4);
        expect(
            screen.getAllByText("Valores diários no período selecionado"),
        ).toHaveLength(4);

        const revenueTable = screen.getByRole("table", {
            name: "Receita diária: valores diários no período selecionado",
        });
        expect(
            within(revenueTable).getByRole("row", {
                name: "2026-12-01 R$ 12.345,60 R$ 1.234,56 R$ 11.111,04",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("table", {
                name: "Cancelamentos diários: valores diários no período selecionado",
            }),
        ).toHaveTextContent("Quartos cancelados");
    });

    it("shows an empty state when the period has no analytics", () => {
        render(
            <ManagerAnalyticsView
                analytics={buildAnalytics({
                    reservations: {
                        count: 0,
                        cancellations: 0,
                        noShows: 0,
                    },
                    revenue: {
                        grossAmount: "0.00",
                        platformCommission: "0.00",
                        netAmount: "0.00",
                        averageTicket: "0.00",
                    },
                    occupancy: {
                        soldNights: 0,
                        availableNights: 0,
                        rate: "0.00",
                    },
                    daily: [],
                })}
            />,
        );

        expect(
            screen.getByText("Nenhum dado analítico no período"),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
    });
});
