import { Suspense } from "react";
import {
    AdminDashboardContent,
    AdminDashboardLoading,
} from "../../../modules/dashboard/components/admin-dashboard-content.jsx";

export const metadata = { title: "Painel admin | Reserva de Hotéis" };

export default function AdminDashboardPage() {
    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Painel admin
                </h1>
                <p className="text-muted-foreground text-sm">
                    Visão geral da plataforma. Clique em um indicador para abrir
                    a área correspondente.
                </p>
            </header>
            <Suspense fallback={<AdminDashboardLoading />}>
                <AdminDashboardContent />
            </Suspense>
        </>
    );
}
