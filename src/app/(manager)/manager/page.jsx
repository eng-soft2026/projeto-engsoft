import { Suspense } from "react";
import { USER_ROLES } from "../../../constants/user-roles.js";
import { requirePageRole } from "../../../modules/auth/guards.js";
import {
    ManagerDashboardContent,
    ManagerDashboardLoading,
} from "../../../modules/dashboard/components/manager-dashboard-content.jsx";
import { readManagerDashboardQuery } from "../../../modules/dashboard/manager-dashboard-filters.js";

export const metadata = { title: "Painel do gestor | Reserva de Hotéis" };

export default async function ManagerDashboardPage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const { filters, periodError } = readManagerDashboardQuery(
        await searchParams,
    );

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Painel do gestor
                </h1>
                <p className="text-muted-foreground text-sm">
                    Indicadores dos seus hotéis. Filtre por hotel, unidade, tipo
                    de acomodação e período.
                </p>
            </header>
            <Suspense fallback={<ManagerDashboardLoading />}>
                <ManagerDashboardContent
                    manager={manager}
                    filters={filters}
                    periodError={periodError}
                />
            </Suspense>
        </>
    );
}
