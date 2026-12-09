import {
    createAnalyticsChart,
    metricColumn,
} from "./manager-analytics-chart-data.js";

function buildScopes(analytics) {
    if (!analytics?.global) {
        return [];
    }
    return [analytics.global, ...(analytics.byHotel ?? [])].map((summary) => ({
        scope: summary.hotelName ?? "Todos os hotéis",
        grossAmount: summary.revenue.grossAmount,
        platformCommission: summary.revenue.platformCommission,
        netAmount: summary.revenue.netAmount,
        averageTicket: summary.revenue.averageTicket,
        rate: summary.occupancy.rate,
        soldNights: summary.occupancy.soldNights,
        availableNights: summary.occupancy.availableNights,
        cancellations: summary.reservations.cancellations,
    }));
}

function buildChart({ key, title, chartKind, scopes, columns, plotColumns }) {
    return createAnalyticsChart({
        key,
        title,
        chartKind,
        daily: scopes,
        columns,
        plotColumns,
        labelDataKey: "scope",
        description: "Totais do período selecionado",
        rowLabel: "Escopo",
        variant: "bar",
    });
}

export function buildAdminAnalyticsCharts(analytics) {
    const scopes = buildScopes(analytics);
    if (scopes.length === 0) {
        return { hasData: false, charts: [] };
    }

    const revenueColumns = [
        metricColumn("grossAmount", "Receita bruta", "currency"),
        metricColumn(
            "platformCommission",
            "Comissão da plataforma",
            "currency",
        ),
        metricColumn("netAmount", "Receita líquida", "currency"),
    ];
    const occupancyColumns = [
        metricColumn("rate", "Taxa de ocupação", "rate"),
        metricColumn("soldNights", "Noites vendidas", "count"),
        metricColumn("availableNights", "Capacidade em noites", "count"),
    ];
    const cancellationColumns = [
        metricColumn("cancellations", "Quartos cancelados", "count"),
    ];
    const averageTicketColumns = [
        metricColumn("averageTicket", "Ticket médio", "currency"),
    ];

    return {
        hasData: true,
        charts: [
            buildChart({
                key: "revenue",
                title: "Receita por escopo",
                chartKind: "currency",
                scopes,
                columns: revenueColumns,
                plotColumns: revenueColumns,
            }),
            buildChart({
                key: "occupancy",
                title: "Ocupação por escopo",
                chartKind: "rate",
                scopes,
                columns: occupancyColumns,
                plotColumns: occupancyColumns.slice(0, 1),
            }),
            buildChart({
                key: "cancellations",
                title: "Cancelamentos por escopo",
                chartKind: "count",
                scopes,
                columns: cancellationColumns,
                plotColumns: cancellationColumns,
            }),
            buildChart({
                key: "averageTicket",
                title: "Ticket médio por escopo",
                chartKind: "currency",
                scopes,
                columns: averageTicketColumns,
                plotColumns: averageTicketColumns,
            }),
        ],
    };
}
