import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { reservationService as defaultReservationService } from "../../../services/reservation-service.js";
import { unitService as defaultUnitService } from "../../../services/unit-service.js";
import {
    resolveSelectedHotelId,
    scopeFiltersToOptions,
} from "../manager-reservation-filters.js";
import { ManagerReservationFilterForm } from "./manager-reservation-filter-form.jsx";
import { ManagerReservationList } from "./manager-reservation-list.jsx";

export const MANAGER_RESERVATIONS_ERROR_MESSAGE =
    "Não foi possível carregar as reservas. Atualize a página para tentar novamente.";

export const CREATE_HOTEL_HREF = "/manager/hotels/new";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

function NoHotelsState() {
    return (
        <EmptyState
            icon={Building2}
            title="Nenhum hotel cadastrado"
            description="As reservas aparecem aqui depois que você cadastrar um hotel."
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

export async function ManagerReservationsContent({
    manager,
    query,
    now = new Date(),
    hotelService = defaultHotelService,
    unitService = defaultUnitService,
    reservationService = defaultReservationService,
}) {
    const { filters, page, pageSize, periodError } = query;
    try {
        const { items: hotels } = await hotelService.listManagedHotels(
            manager,
            ALL_ITEMS_PAGE,
        );
        if (hotels.length === 0) {
            return <NoHotelsState />;
        }
        const hotelId = resolveSelectedHotelId(filters.hotelId, hotels);
        const { items: units } = await unitService.listUnits(
            manager,
            hotelId,
            ALL_ITEMS_PAGE,
        );
        const scopedFilters = scopeFiltersToOptions(filters, {
            hotels,
            units,
        });
        const { hotelId: selectedHotelId, ...listFilters } = scopedFilters;
        const result = await reservationService.listHotelReservations(
            manager,
            selectedHotelId,
            { page, pageSize, ...listFilters },
        );
        return (
            <div className="flex flex-col gap-6">
                <ManagerReservationFilterForm
                    filters={scopedFilters}
                    periodError={periodError}
                    hotels={hotels}
                    units={units}
                />
                <ManagerReservationList
                    items={result.items}
                    filters={scopedFilters}
                    page={page}
                    pageSize={pageSize}
                    total={result.total}
                    now={now}
                />
            </div>
        );
    } catch (error) {
        logger.error("Manager reservations failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_RESERVATIONS_ERROR_MESSAGE} />;
    }
}
