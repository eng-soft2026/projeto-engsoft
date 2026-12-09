import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { managerDashboardService as defaultManagerDashboardService } from "../../../services/manager-dashboard-service.js";
import { restrictFiltersToOptions } from "../manager-dashboard-filters.js";
import { ManagerDashboardFilterForm } from "./manager-dashboard-filter-form.jsx";
import { ManagerFinanceView } from "./manager-finance-view.jsx";

export const MANAGER_FINANCE_ERROR_MESSAGE =
    "Não foi possível carregar os dados financeiros. Atualize a página.";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

export function ManagerFinanceLoading() {
    return (
        <div className="text-muted-foreground flex items-center gap-2 py-10">
            <Spinner label="Carregando dados financeiros" className="size-6" />
            <p>Carregando dados financeiros...</p>
        </div>
    );
}

export async function ManagerFinanceContent({
    manager,
    filters = {},
    periodError,
    hotelService = defaultHotelService,
    managerDashboardService = defaultManagerDashboardService,
}) {
    try {
        const { items: hotels } = await hotelService.listManagedHotels(
            manager,
            ALL_ITEMS_PAGE,
        );
        if (hotels.length === 0) {
            return (
                <EmptyState
                    icon={Building2}
                    title="Nenhum hotel cadastrado"
                    description="Os dados financeiros aparecem após o cadastro de um hotel."
                    action={
                        <Link
                            href="/manager/hotels/new"
                            className="text-primary text-sm font-medium hover:underline"
                        >
                            Criar hotel
                        </Link>
                    }
                />
            );
        }

        const scopedFilters = restrictFiltersToOptions(filters, { hotels });
        const dashboard = await managerDashboardService.getDashboard(
            manager,
            scopedFilters,
        );

        return (
            <div className="flex flex-col gap-6">
                <ManagerDashboardFilterForm
                    filters={scopedFilters}
                    period={dashboard.period}
                    periodError={periodError}
                    hotels={hotels}
                />
                <ManagerFinanceView dashboard={dashboard} />
            </div>
        );
    } catch (error) {
        logger.error("Manager finance failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_FINANCE_ERROR_MESSAGE} />;
    }
}
