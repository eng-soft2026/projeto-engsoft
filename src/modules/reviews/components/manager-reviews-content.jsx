import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { managerReviewService as defaultManagerReviewService } from "../../../services/manager-review-service.js";
import { MANAGER_REVIEWS_PATH } from "../manager-review-labels.js";
import { ManagerReviewList } from "./manager-review-list.jsx";

export const MANAGER_REVIEWS_ERROR_MESSAGE =
    "Não foi possível carregar as avaliações. Atualize a página para tentar novamente.";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

function NoHotelsState() {
    return (
        <EmptyState
            icon={Building2}
            title="Nenhum hotel cadastrado"
            description="As avaliações aparecem aqui depois que você cadastrar um hotel."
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

function HotelFilterForm({ hotels, hotelId }) {
    return (
        <form
            method="get"
            action={MANAGER_REVIEWS_PATH}
            aria-label="Escolher hotel"
            className="rounded-card border-border bg-surface flex flex-wrap items-end gap-3 border p-4"
        >
            <FormField label="Hotel" className="min-w-64">
                <Select
                    id="manager-reviews-hotel"
                    name="hotelId"
                    options={hotels.map(({ id, name }) => ({
                        value: id,
                        label: name,
                    }))}
                    defaultValue={hotelId}
                />
            </FormField>
            <Button type="submit" variant="secondary">
                Ver avaliações
            </Button>
        </form>
    );
}

export function resolveSelectedHotel(hotelId, hotels) {
    return hotels.find(({ id }) => id === hotelId) ?? hotels[0];
}

export async function ManagerReviewsContent({
    manager,
    query,
    hotelService = defaultHotelService,
    managerReviewService = defaultManagerReviewService,
}) {
    try {
        const { items: hotels } = await hotelService.listManagedHotels(
            manager,
            ALL_ITEMS_PAGE,
        );
        if (hotels.length === 0) {
            return <NoHotelsState />;
        }
        const hotel = resolveSelectedHotel(query.hotelId, hotels);
        const result = await managerReviewService.listHotelReviews(
            manager,
            hotel.id,
            { page: query.page, pageSize: query.pageSize },
        );
        return (
            <div className="flex flex-col gap-6">
                <HotelFilterForm hotels={hotels} hotelId={hotel.id} />
                <ManagerReviewList hotel={hotel} result={result} />
            </div>
        );
    } catch (error) {
        logger.error("Manager reviews failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_REVIEWS_ERROR_MESSAGE} />;
    }
}
