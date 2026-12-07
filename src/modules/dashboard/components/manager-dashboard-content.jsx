import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { managerDashboardService as defaultManagerDashboardService } from "../../../services/manager-dashboard-service.js";
import { roomTypeService as defaultRoomTypeService } from "../../../services/room-type-service.js";
import { unitService as defaultUnitService } from "../../../services/unit-service.js";
import { restrictFiltersToOptions } from "../manager-dashboard-filters.js";
import { ManagerDashboardFilterForm } from "./manager-dashboard-filter-form.jsx";
import { ManagerDashboardView } from "./manager-dashboard-view.jsx";

export const MANAGER_DASHBOARD_ERROR_MESSAGE =
    "Não foi possível carregar os indicadores. Atualize a página para tentar novamente.";

export const CREATE_HOTEL_HREF = "/manager/hotels/new";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

export function ManagerDashboardLoading() {
    return (
        <div className="text-muted-foreground flex items-center gap-2 py-10">
            <Spinner label="Carregando indicadores" className="size-6" />
            <p>Carregando indicadores...</p>
        </div>
    );
}

function NoHotelsState() {
    return (
        <EmptyState
            icon={Building2}
            title="Nenhum hotel cadastrado"
            description="Os indicadores aparecem aqui depois que você cadastrar um hotel."
            action={
                <Link
                    href={CREATE_HOTEL_HREF}
                    className="text-primary text-sm font-medium hover:underline"
                >
                    Criar hotel
                </Link>
            }
        />
    );
}

async function loadHotelOptions(
    { manager, hotelId },
    { unitService, roomTypeService },
) {
    if (!hotelId) {
        return { units: [], roomTypes: [] };
    }
    const [unitPage, roomTypePage] = await Promise.all([
        unitService.listUnits(manager, hotelId, ALL_ITEMS_PAGE),
        roomTypeService.listRoomTypes(manager, hotelId, ALL_ITEMS_PAGE),
    ]);
    return { units: unitPage.items, roomTypes: roomTypePage.items };
}

export async function ManagerDashboardContent({
    manager,
    filters = {},
    periodError,
    hotelService = defaultHotelService,
    unitService = defaultUnitService,
    roomTypeService = defaultRoomTypeService,
    managerDashboardService = defaultManagerDashboardService,
}) {
    try {
        const { items: hotels } = await hotelService.listManagedHotels(
            manager,
            ALL_ITEMS_PAGE,
        );
        if (hotels.length === 0) {
            return <NoHotelsState />;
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
                    units={units}
                    roomTypes={roomTypes}
                />
                <ManagerDashboardView dashboard={dashboard} />
            </div>
        );
    } catch (error) {
        logger.error("Manager dashboard failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_DASHBOARD_ERROR_MESSAGE} />;
    }
}
