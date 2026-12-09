import { formatPrice } from "../room-types/room-type-labels.js";

function moneyToMinorUnits(amount) {
    const text = String(amount);
    const sign = text.startsWith("-") ? -1 : 1;
    const [whole = "0", fraction = ""] = text.replace("-", "").split(".");
    const minorUnits =
        BigInt(whole || "0") * 100n +
        BigInt(fraction.padEnd(2, "0").slice(0, 2));
    return Number(minorUnits) * sign;
}

function listPeriodDates(period) {
    const dates = [];
    const [fromYear, fromMonth, fromDay] = period.from.split("-").map(Number);
    const [toYear, toMonth, toDay] = period.to.split("-").map(Number);
    const date = new Date(Date.UTC(fromYear, fromMonth - 1, fromDay));
    const end = Date.UTC(toYear, toMonth - 1, toDay);
    while (date.getTime() < end) {
        dates.push(date.toISOString().slice(0, 10));
        date.setUTCDate(date.getUTCDate() + 1);
    }
    return dates;
}

function fillMissingDates(analytics) {
    if (!Array.isArray(analytics?.daily) || analytics.daily.length === 0) {
        return [];
    }
    const byDate = new Map(analytics.daily.map((entry) => [entry.date, entry]));
    return listPeriodDates(analytics.period).map(
        (date) =>
            byDate.get(date) ?? {
                date,
                grossAmount: "0.00",
                platformCommission: "0.00",
                netAmount: "0.00",
                reservationCount: 0,
                averageTicket: "0.00",
                cancellations: 0,
                noShows: 0,
                soldNights: 0,
                availableNights: 0,
                occupancyRate: "0.00",
            },
    );
}

export function metricColumn(dataKey, label, chartKind) {
    return { dataKey, label, chartKind };
}

export function createAnalyticsChart({
    key,
    title,
    chartKind,
    daily,
    columns,
    plotColumns,
    labelDataKey = "date",
    description,
    rowLabel,
    variant = "line",
}) {
    const plotRows = daily.map((day) => {
        const row = { [labelDataKey]: day[labelDataKey] };
        for (const column of plotColumns) {
            row[column.dataKey] =
                column.chartKind === "currency"
                    ? moneyToMinorUnits(day[column.dataKey])
                    : Number(day[column.dataKey]);
        }
        return row;
    });
    const tableRows = daily.map((day) => ({
        ...(labelDataKey === "date"
            ? { date: day.date }
            : { label: day[labelDataKey] }),
        values: columns.map((column) => ({
            dataKey: column.dataKey,
            displayValue:
                column.chartKind === "currency"
                    ? formatPrice(day[column.dataKey])
                    : column.chartKind === "rate"
                      ? `${String(day[column.dataKey]).replace(".", ",")}%`
                      : String(day[column.dataKey]),
        })),
    }));
    return {
        key,
        title,
        chartKind,
        labelDataKey,
        description,
        rowLabel,
        variant,
        plotRows,
        tableRows,
        plotColumns,
        tableColumns: columns,
    };
}

export function buildManagerAnalyticsCharts(analytics) {
    const daily = fillMissingDates(analytics);
    if (daily.length === 0) {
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
        metricColumn("occupancyRate", "Taxa de ocupação", "rate"),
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
            createAnalyticsChart({
                key: "revenue",
                title: "Receita diária",
                chartKind: "currency",
                daily,
                columns: revenueColumns,
                plotColumns: revenueColumns,
            }),
            createAnalyticsChart({
                key: "occupancy",
                title: "Ocupação diária",
                chartKind: "rate",
                daily,
                columns: occupancyColumns,
                plotColumns: occupancyColumns.slice(0, 1),
            }),
            createAnalyticsChart({
                key: "cancellations",
                title: "Cancelamentos diários",
                chartKind: "count",
                daily,
                columns: cancellationColumns,
                plotColumns: cancellationColumns,
            }),
            createAnalyticsChart({
                key: "averageTicket",
                title: "Ticket médio diário",
                chartKind: "currency",
                daily,
                columns: averageTicketColumns,
                plotColumns: averageTicketColumns,
            }),
        ],
    };
}

export function formatManagerAnalyticsAxisTick(value, chartKind) {
    if (chartKind === "currency") {
        const minorUnits = Math.trunc(Number(value));
        const sign = minorUnits < 0 ? "-" : "";
        const digits = String(Math.abs(minorUnits)).padStart(3, "0");
        return formatPrice(`${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`);
    }
    if (chartKind === "rate") {
        return `${String(value).replace(".", ",")}%`;
    }
    return String(value);
}
