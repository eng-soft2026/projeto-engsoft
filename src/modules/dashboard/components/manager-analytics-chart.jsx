"use client";

import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { formatManagerAnalyticsAxisTick } from "../manager-analytics-chart-data.js";

const SERIES_COLORS = [
    "var(--color-primary)",
    "var(--color-success)",
    "var(--color-warning)",
];

function formatDateTick(value) {
    return `${value.slice(8, 10)}/${value.slice(5, 7)}`;
}

function AnalyticsTable({ chart }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                    {chart.title}: valores diários no período selecionado
                </caption>
                <thead>
                    <tr className="border-border border-b">
                        <th
                            scope="col"
                            className="text-muted-foreground py-2 pr-4 font-medium"
                        >
                            Data
                        </th>
                        {chart.tableColumns.map((column) => (
                            <th
                                key={column.dataKey}
                                scope="col"
                                className="text-muted-foreground py-2 pr-4 text-right font-medium"
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {chart.tableRows.map((row) => (
                        <tr
                            key={row.date}
                            className="border-border border-b last:border-0"
                        >
                            <th
                                scope="row"
                                className="text-foreground py-2 pr-4 font-normal"
                            >
                                {row.date}
                            </th>
                            {row.values.map((value) => (
                                <td
                                    key={value.dataKey}
                                    className="text-foreground py-2 pr-4 text-right tabular-nums"
                                >
                                    {value.displayValue}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function AnalyticsTimeSeriesChart({ chart }) {
    const tickFormatter = (value) =>
        formatManagerAnalyticsAxisTick(value, chart.chartKind);

    return (
        <div aria-hidden="true" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={chart.plotRows}
                    margin={{ top: 8, right: 20, bottom: 8, left: 8 }}
                >
                    <CartesianGrid
                        stroke="var(--color-border)"
                        strokeDasharray="3 3"
                        vertical={false}
                    />
                    <XAxis
                        dataKey="date"
                        tickFormatter={formatDateTick}
                        tick={{ fill: "var(--color-muted-foreground)" }}
                        axisLine={{ stroke: "var(--color-border)" }}
                        tickLine={false}
                        minTickGap={12}
                    />
                    <YAxis
                        domain={[0, "auto"]}
                        tickFormatter={tickFormatter}
                        tick={{ fill: "var(--color-muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                        width={72}
                    />
                    <Tooltip
                        labelFormatter={(value) => value}
                        formatter={(value, name) => [
                            tickFormatter(value),
                            name,
                        ]}
                    />
                    {chart.plotColumns.map((column, index) => (
                        <Line
                            key={column.dataKey}
                            dataKey={column.dataKey}
                            name={column.label}
                            stroke={
                                chart.key === "cancellations"
                                    ? "var(--color-danger)"
                                    : SERIES_COLORS[
                                          index % SERIES_COLORS.length
                                      ]
                            }
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4 }}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

export function ManagerAnalyticsChart({ chart }) {
    return (
        <Card className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <CardTitle>{chart.title}</CardTitle>
                <p className="text-muted-foreground text-sm">
                    Valores diários no período selecionado
                </p>
            </div>
            <AnalyticsTimeSeriesChart chart={chart} />
            <AnalyticsTable chart={chart} />
        </Card>
    );
}
