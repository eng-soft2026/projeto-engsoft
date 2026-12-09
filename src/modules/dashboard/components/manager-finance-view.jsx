import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatManagerDashboardPeriod } from "./manager-dashboard-view.jsx";

export function buildManagerFinanceRows(dashboard) {
    const { grossAmount, platformCommission, netAmount } = dashboard.revenue;
    return [
        { key: "grossAmount", label: "Receita bruta", amount: grossAmount },
        {
            key: "platformCommission",
            label: "Comissão da plataforma",
            amount: platformCommission,
        },
        { key: "netAmount", label: "Valor líquido", amount: netAmount },
    ];
}

export function ManagerFinanceView({ dashboard }) {
    const rows = buildManagerFinanceRows(dashboard);
    const hasRevenue = rows.some(({ amount }) => Number(amount) > 0);

    return (
        <div className="flex flex-col gap-4">
            <p className="text-muted-foreground text-sm">
                {formatManagerDashboardPeriod(dashboard.period)}
            </p>
            {hasRevenue ? (
                <Card className="flex flex-col gap-4">
                    <CardTitle>Resumo financeiro</CardTitle>
                    <dl className="divide-border divide-y">
                        {rows.map(({ key, label, amount }) => (
                            <div
                                key={key}
                                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                                <dt className="text-muted-foreground text-sm">
                                    {label}
                                </dt>
                                <dd className="text-foreground text-lg font-semibold">
                                    {formatPrice(amount)}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </Card>
            ) : (
                <EmptyState
                    title="Nenhuma receita no período"
                    description="Os valores aparecem quando houver reservas confirmadas ou concluídas."
                />
            )}
        </div>
    );
}
