import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { formatManagerDashboardPeriod } from "./manager-dashboard-view.jsx";
import { ManagerAnalyticsChart } from "./manager-analytics-chart.jsx";
import { buildManagerAnalyticsCharts } from "../manager-analytics-chart-data.js";

export function ManagerAnalyticsView({ analytics }) {
    const { hasData, charts } = buildManagerAnalyticsCharts(analytics);

    return (
        <div className="flex flex-col gap-6">
            <p className="text-muted-foreground text-sm">
                {formatManagerDashboardPeriod(analytics.period)}
            </p>
            {hasData ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {charts.map((chart) => (
                        <ManagerAnalyticsChart key={chart.key} chart={chart} />
                    ))}
                </div>
            ) : (
                <EmptyState
                    title="Nenhum dado analítico no período"
                    description="Os gráficos serão exibidos quando houver reservas ou cancelamentos no período selecionado."
                />
            )}
        </div>
    );
}
