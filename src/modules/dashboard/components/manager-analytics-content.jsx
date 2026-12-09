import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { analyticsService as defaultAnalyticsService } from "../../../services/analytics-service.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { roomTypeService as defaultRoomTypeService } from "../../../services/room-type-service.js";
import { unitService as defaultUnitService } from "../../../services/unit-service.js";
import { restrictFiltersToOptions } from "../manager-dashboard-filters.js";
import { ManagerDashboardFilterForm } from "./manager-dashboard-filter-form.jsx";
import { ManagerAnalyticsView } from "./manager-analytics-view.jsx";

export const MANAGER_ANALYTICS_ERROR_MESSAGE =
    "Não foi possível carregar os gráficos. Atualize a página para tentar novamente.";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

async function loadHotelOptions({ manager, hotelId }, services) {
    if (!hotelId) {
        return { units: [], roomTypes: [] };
    }
    const [unitPage, roomTypePage] = await Promise.all([
        services.unitService.listUnits(manager, hotelId, ALL_ITEMS_PAGE),
        services.roomTypeService.listRoomTypes(
            manager,
            hotelId,
            ALL_ITEMS_PAGE,
        ),
    ]);
    return { units: unitPage.items, roomTypes: roomTypePage.items };
}

export async function ManagerAnalyticsContent({
    manager,
    filters = {},
    periodError,
    hotelService = defaultHotelService,
    unitService = defaultUnitService,
    roomTypeService = defaultRoomTypeService,
    analyticsService = defaultAnalyticsService,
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
                    description="Os gráficos aparecem após o cadastro de um hotel."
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

        const hotelId = restrictFiltersToOptions(filters, { hotels }).hotelId;
        const { units, roomTypes } = await loadHotelOptions(
            { manager, hotelId },
            { unitService, roomTypeService },
        );
        const scopedFilters = restrictFiltersToOptions(filters, {
            hotels,
            units,
            roomTypes,
        });
        const analytics = await analyticsService.getAnalytics(
            manager,
            scopedFilters,
        );

        return (
            <div className="flex flex-col gap-6">
                <ManagerDashboardFilterForm
                    filters={scopedFilters}
                    period={analytics.period}
                    periodError={periodError}
                    hotels={hotels}
                    units={units}
                    roomTypes={roomTypes}
                />
                <ManagerAnalyticsView analytics={analytics} />
            </div>
        );
    } catch (error) {
        logger.error("Manager analytics failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_ANALYTICS_ERROR_MESSAGE} />;
    }
}
