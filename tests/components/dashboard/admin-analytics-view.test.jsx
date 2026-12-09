import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminAnalyticsView } from "../../../src/modules/dashboard/components/admin-analytics-view.jsx";

vi.mock("recharts", () => ({
    Bar: () => null,
    BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
    CartesianGrid: () => null,
    Line: () => null,
    LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
}));

const ANALYTICS = {
    period: { from: "2026-12-01", to: "2027-01-01" },
    global: {
        reservations: { count: 1, cancellations: 1, noShows: 0 },
        revenue: {
            grossAmount: "200.00",
            platformCommission: "20.00",
            netAmount: "180.00",
            averageTicket: "200.00",
        },
        occupancy: { soldNights: 1, availableNights: 10, rate: "10.00" },
        refunds: null,
    },
    byHotel: [
        {
            hotelId: "hotel-1",
            hotelName: "Hotel Central",
            reservations: { count: 1, cancellations: 1, noShows: 0 },
            revenue: {
                grossAmount: "200.00",
                platformCommission: "20.00",
                netAmount: "180.00",
                averageTicket: "200.00",
            },
            occupancy: {
                soldNights: 1,
                availableNights: 10,
                rate: "10.00",
            },
            refunds: null,
        },
    ],
};

describe("AdminAnalyticsView", () => {
    it("renders reusable charts labelled as period totals for global and hotel scopes", () => {
        render(<AdminAnalyticsView analytics={ANALYTICS} />);

        expect(screen.getAllByTestId("bar-chart")).toHaveLength(4);
        expect(
            screen.getAllByText("Totais do período selecionado"),
        ).toHaveLength(4);
        expect(
            screen.getByRole("table", {
                name: "Receita por escopo: Totais do período selecionado",
            }),
        ).toBeInTheDocument();
        const revenueTable = screen.getByRole("table", {
            name: "Receita por escopo: Totais do período selecionado",
        });
        expect(
            within(revenueTable).getByRole("row", {
                name: "Todos os hotéis R$ 200,00 R$ 20,00 R$ 180,00",
            }),
        ).toBeInTheDocument();
        expect(
            within(revenueTable).getByRole("row", {
                name: "Hotel Central R$ 200,00 R$ 20,00 R$ 180,00",
            }),
        ).toBeInTheDocument();
    });

    it("shows the empty state without a global summary", () => {
        render(
            <AdminAnalyticsView
                analytics={{
                    period: { from: "2026-12-01", to: "2027-01-01" },
                }}
            />,
        );

        expect(
            screen.getByText("Nenhum dado analítico no período"),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    });
});
