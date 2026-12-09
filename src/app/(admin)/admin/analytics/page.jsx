import { Suspense } from "react";
import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { AdminDashboardLoading } from "../../../../modules/dashboard/components/admin-dashboard-content.jsx";
import { AdminAnalyticsContent } from "../../../../modules/dashboard/components/admin-analytics-content.jsx";
import { readAdminAnalyticsQuery } from "../../../../modules/dashboard/admin-analytics-filters.js";

export const metadata = { title: "Analytics global | Reserva de Hotéis" };

export default async function AdminAnalyticsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { filters, periodError } = readAdminAnalyticsQuery(
        (await searchParams) ?? {},
    );

    return (
        <section className="flex w-full flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Analytics global
                </h1>
                <p className="text-muted-foreground text-sm">
                    Indicadores globais e comparação por hotel no período
                    selecionado.
                </p>
            </header>
            <Suspense fallback={<AdminDashboardLoading />}>
                <AdminAnalyticsContent
                    admin={admin}
                    filters={filters}
                    periodError={periodError}
                />
            </Suspense>
        </section>
    );
}
