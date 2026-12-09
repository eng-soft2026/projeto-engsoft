import { describe, expect, it } from "vitest";
import { buildManagerAnalyticsCharts } from "../../../src/modules/dashboard/manager-analytics-chart-data.js";

function analytics(daily, period = { from: "2026-12-01", to: "2026-12-04" }) {
    return { period, daily };
}

describe("buildManagerAnalyticsCharts", () => {
    it("builds daily chart and accessible table series from analytics", () => {
        const result = buildManagerAnalyticsCharts(
            analytics([
                {
                    date: "2026-12-01",
                    grossAmount: "100.25",
                    platformCommission: "10.03",
                    netAmount: "90.22",
                    reservationCount: 1,
                    averageTicket: "100.25",
                    cancellations: 1,
                    noShows: 0,
                    soldNights: 2,
                    availableNights: 4,
                    occupancyRate: "50.00",
                },
                {
                    date: "2026-12-03",
                    grossAmount: "200.00",
                    platformCommission: "20.00",
                    netAmount: "180.00",
                    reservationCount: 2,
                    averageTicket: "100.00",
                    cancellations: 0,
                    noShows: 1,
                    soldNights: 1,
                    availableNights: 4,
                    occupancyRate: "25.00",
                },
            ]),
        );

        expect(result.hasData).toBe(true);
        expect(result.charts.map(({ title }) => title)).toEqual([
            "Receita diária",
            "Ocupação diária",
            "Cancelamentos diários",
            "Ticket médio diário",
        ]);
        expect(result.charts[0].plotRows).toEqual([
            {
                date: "2026-12-01",
                grossAmount: 10025,
                platformCommission: 1003,
                netAmount: 9022,
            },
            {
                date: "2026-12-02",
                grossAmount: 0,
                platformCommission: 0,
                netAmount: 0,
            },
            {
                date: "2026-12-03",
                grossAmount: 20000,
                platformCommission: 2000,
                netAmount: 18000,
            },
        ]);
        expect(result.charts[0].tableRows[1]).toEqual({
            date: "2026-12-02",
            values: [
                { dataKey: "grossAmount", displayValue: "R$ 0,00" },
                {
                    dataKey: "platformCommission",
                    displayValue: "R$ 0,00",
                },
                { dataKey: "netAmount", displayValue: "R$ 0,00" },
            ],
        });
        expect(result.charts[1].tableRows[0].values).toEqual([
            { dataKey: "occupancyRate", displayValue: "50,00%" },
            { dataKey: "soldNights", displayValue: "2" },
            { dataKey: "availableNights", displayValue: "4" },
        ]);
        expect(result.charts[2].plotRows[1]).toEqual({
            date: "2026-12-02",
            cancellations: 0,
        });
        expect(result.charts[3].tableRows[0].values[0]).toEqual({
            dataKey: "averageTicket",
            displayValue: "R$ 100,25",
        });
    });

    it("returns an empty chart set when the selected period has no data", () => {
        expect(buildManagerAnalyticsCharts(analytics([]))).toEqual({
            hasData: false,
            charts: [],
        });
    });

    it("returns an empty chart set when analytics is absent", () => {
        expect(buildManagerAnalyticsCharts(null)).toEqual({
            hasData: false,
            charts: [],
        });
    });
});
