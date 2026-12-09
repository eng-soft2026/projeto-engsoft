import { Suspense } from "react";
import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { ManagerDashboardLoading } from "../../../../modules/dashboard/components/manager-dashboard-content.jsx";
import { ManagerAnalyticsContent } from "../../../../modules/dashboard/components/manager-analytics-content.jsx";
import { readManagerDashboardQuery } from "../../../../modules/dashboard/manager-dashboard-filters.js";

export const metadata = { title: "Analytics | Reserva de Hotéis" };

export default async function ManagerAnalyticsPage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const { filters, periodError } = readManagerDashboardQuery(
        (await searchParams) ?? {},
    );

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Analytics
                </h1>
                <p className="text-muted-foreground text-sm">
                    Indicadores dos seus hotéis no período selecionado.
                </p>
            </header>
            <Suspense fallback={<ManagerDashboardLoading />}>
                <ManagerAnalyticsContent
                    manager={manager}
                    filters={filters}
                    periodError={periodError}
                />
            </Suspense>
        </section>
    );
}
