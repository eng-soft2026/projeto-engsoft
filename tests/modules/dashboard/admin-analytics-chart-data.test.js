import { describe, expect, it } from "vitest";
import { buildAdminAnalyticsCharts } from "../../../src/modules/dashboard/admin-analytics-chart-data.js";

function scope(overrides = {}) {
    return {
        reservations: { count: 2, cancellations: 1, noShows: 0 },
        revenue: {
            grossAmount: "300.25",
            platformCommission: "30.03",
            netAmount: "270.22",
            averageTicket: "150.12",
            serviceFee: "30.03",
        },
        occupancy: { soldNights: 3, availableNights: 10, rate: "30.00" },
        refunds: null,
        ...overrides,
    };
}

describe("buildAdminAnalyticsCharts", () => {
    it("transforms global and per-hotel aggregates into reusable charts", () => {
        const result = buildAdminAnalyticsCharts({
            global: scope(),
            byHotel: [
                {
                    hotelId: "hotel-1",
                    hotelName: "Hotel Atlântico",
                    ...scope({
                        reservations: {
                            count: 1,
                            cancellations: 0,
                            noShows: 0,
                        },
                        revenue: {
                            grossAmount: "120.50",
                            platformCommission: "12.05",
                            netAmount: "108.45",
                            averageTicket: "120.50",
                            serviceFee: "12.05",
                        },
                    }),
                },
            ],
        });

        expect(result.hasData).toBe(true);
        expect(result.charts).toHaveLength(4);
        expect(result.charts[0]).toMatchObject({
            variant: "bar",
            labelDataKey: "scope",
            description: "Totais do período selecionado",
            rowLabel: "Escopo",
            plotRows: [
                {
                    scope: "Todos os hotéis",
                    grossAmount: 30025,
                    platformCommission: 3003,
                    netAmount: 27022,
                },
                {
                    scope: "Hotel Atlântico",
                    grossAmount: 12050,
                    platformCommission: 1205,
                    netAmount: 10845,
                },
            ],
        });
        expect(result.charts[1].plotRows).toEqual([
            { scope: "Todos os hotéis", rate: 30 },
            { scope: "Hotel Atlântico", rate: 30 },
        ]);
        expect(result.charts[2].tableRows[0]).toMatchObject({
            label: "Todos os hotéis",
            values: [{ dataKey: "cancellations", displayValue: "1" }],
        });
    });

    it("returns no charts when the analytics response is absent", () => {
        expect(buildAdminAnalyticsCharts(null)).toEqual({
            hasData: false,
            charts: [],
        });
    });

    it("keeps the global scope when there are no hotel rows", () => {
        const result = buildAdminAnalyticsCharts({ global: scope() });

        expect(result.hasData).toBe(true);
        expect(result.charts[0].plotRows).toHaveLength(1);
        expect(result.charts[0].plotRows[0].scope).toBe("Todos os hotéis");
    });
});
