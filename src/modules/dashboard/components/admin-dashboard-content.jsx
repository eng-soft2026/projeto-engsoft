import { FormError } from "../../../components/ui/form-error.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { logger, serializeError } from "../../../lib/logger.js";
import { adminDashboardService as defaultAdminDashboardService } from "../../../services/admin-dashboard-service.js";
import { AdminDashboardView } from "./admin-dashboard-view.jsx";

export const ADMIN_DASHBOARD_ERROR_MESSAGE =
    "Não foi possível carregar os indicadores. Atualize a página para tentar novamente.";

export function AdminDashboardLoading() {
    return (
        <div className="text-muted-foreground flex items-center gap-2 py-10">
            <Spinner label="Carregando indicadores" className="size-6" />
            <p>Carregando indicadores...</p>
        </div>
    );
}

export async function AdminDashboardContent({
    adminDashboardService = defaultAdminDashboardService,
} = {}) {
    try {
        const dashboard = await adminDashboardService.getDashboard();
        return <AdminDashboardView dashboard={dashboard} />;
    } catch (error) {
        logger.error("Admin dashboard failed to load", {
            error: serializeError(error),
        });
        return <FormError message={ADMIN_DASHBOARD_ERROR_MESSAGE} />;
    }
}
