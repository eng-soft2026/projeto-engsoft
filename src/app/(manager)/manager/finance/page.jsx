import { Suspense } from "react";
import { USER_ROLES } from "../../../../constants/user-roles.js";
import { ManagerDashboardLoading } from "../../../../modules/dashboard/components/manager-dashboard-content.jsx";
import { ManagerFinanceContent } from "../../../../modules/dashboard/components/manager-finance-content.jsx";
import { readManagerDashboardQuery } from "../../../../modules/dashboard/manager-dashboard-filters.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";

export const metadata = { title: "Financeiro | Reserva de Hotéis" };

export default async function ManagerFinancePage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const query = readManagerDashboardQuery((await searchParams) ?? {});

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Financeiro
                </h1>
                <p className="text-muted-foreground text-sm">
                    Receita bruta, comissão da plataforma e valor líquido no
                    período selecionado.
                </p>
            </header>
            <Suspense fallback={<ManagerDashboardLoading />}>
                <ManagerFinanceContent
                    manager={manager}
                    filters={query.filters}
                    periodError={query.periodError}
                />
            </Suspense>
        </section>
    );
}
