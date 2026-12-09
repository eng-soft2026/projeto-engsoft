import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { MAX_PAGE_SIZE } from "../../../constants/pagination.js";
import { PROMOTION_TARGET_TYPES } from "../../../constants/promotion.js";
import { logger, serializeError } from "../../../lib/logger.js";
import { canOperateHotel } from "../../hotels/hotel-status-machine.js";
import { hotelService as defaultHotelService } from "../../../services/hotel-service.js";
import { promotionService as defaultPromotionService } from "../../../services/promotion-service.js";
import { roomService as defaultRoomService } from "../../../services/room-service.js";
import { roomTypeService as defaultRoomTypeService } from "../../../services/room-type-service.js";
import { unitService as defaultUnitService } from "../../../services/unit-service.js";
import {
    MANAGER_PROMOTIONS_PATH,
    buildManagerPromotionsHref,
} from "../promotion-labels.js";
import { ManagerPromotionPanel } from "./manager-promotion-panel.jsx";

export const MANAGER_PROMOTIONS_ERROR_MESSAGE =
    "Não foi possível carregar as promoções. Atualize a página para tentar novamente.";

export const NOT_OPERABLE_HOTEL_MESSAGE =
    "Este hotel não está em rascunho nem publicado: as promoções podem ser desativadas, mas não criadas, editadas ou ativadas.";

const ALL_ITEMS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

function NoHotelsState() {
    return (
        <EmptyState
            icon={Building2}
            title="Nenhum hotel cadastrado"
            description="As promoções aparecem aqui depois que você cadastrar um hotel."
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
            action={MANAGER_PROMOTIONS_PATH}
            aria-label="Escolher hotel"
            className="rounded-card border-border bg-surface flex flex-wrap items-end gap-3 border p-4"
        >
            <FormField label="Hotel" className="min-w-64">
                <Select
                    id="manager-promotions-hotel"
                    name="hotelId"
                    options={hotels.map(({ id, name }) => ({
                        value: id,
                        label: name,
                    }))}
                    defaultValue={hotelId}
                />
            </FormField>
            <Button type="submit" variant="secondary">
                Ver promoções
            </Button>
        </form>
    );
}

export function resolveSelectedHotel(hotelId, hotels) {
    return hotels.find(({ id }) => id === hotelId) ?? hotels[0];
}

function withInactiveSuffix(label, isActive) {
    return isActive === false ? `${label} (inativo)` : label;
}

export function buildTargetGroups({ hotel, units, roomTypes, rooms }) {
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    return [
        {
            type: PROMOTION_TARGET_TYPES.HOTEL,
            options: [{ id: hotel.id, label: hotel.name }],
        },
        {
            type: PROMOTION_TARGET_TYPES.UNIT,
            options: units.map((unit) => ({
                id: unit.id,
                label: withInactiveSuffix(unit.name, unit.isActive),
            })),
        },
        {
            type: PROMOTION_TARGET_TYPES.ROOM_TYPE,
            options: roomTypes.map((roomType) => ({
                id: roomType.id,
                label: withInactiveSuffix(roomType.name, roomType.isActive),
            })),
        },
        {
            type: PROMOTION_TARGET_TYPES.ROOM,
            options: rooms.map((room) => ({
                id: room.id,
                label: withInactiveSuffix(
                    `Quarto ${room.number} · ${unitNames.get(room.unitId) ?? ""}`,
                    room.isActive,
                ),
            })),
        },
    ];
}

async function loadTargetGroups(
    manager,
    hotel,
    { unitService, roomTypeService, roomService },
) {
    const [{ items: units }, { items: roomTypes }] = await Promise.all([
        unitService.listUnits(manager, hotel.id, ALL_ITEMS_PAGE),
        roomTypeService.listRoomTypes(manager, hotel.id, ALL_ITEMS_PAGE),
    ]);
    const roomPages = await Promise.all(
        units.map((unit) =>
            roomService.listRooms(manager, unit.id, ALL_ITEMS_PAGE),
        ),
    );
    const rooms = roomPages.flatMap(({ items }) => items);
    return buildTargetGroups({ hotel, units, roomTypes, rooms });
}

export async function ManagerPromotionsContent({
    manager,
    query,
    today,
    hotelService = defaultHotelService,
    promotionService = defaultPromotionService,
    unitService = defaultUnitService,
    roomTypeService = defaultRoomTypeService,
    roomService = defaultRoomService,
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
        const [result, targetGroups] = await Promise.all([
            promotionService.listPromotions(manager, {
                hotelId: hotel.id,
                page: query.page,
                pageSize: query.pageSize,
            }),
            loadTargetGroups(manager, hotel, {
                unitService,
                roomTypeService,
                roomService,
            }),
        ]);
        const canManage = canOperateHotel(hotel.status);
        return (
            <div className="flex flex-col gap-6">
                <HotelFilterForm hotels={hotels} hotelId={hotel.id} />
                {!canManage && (
                    <p className="text-muted-foreground text-sm">
                        {NOT_OPERABLE_HOTEL_MESSAGE}
                    </p>
                )}
                <ManagerPromotionPanel
                    promotions={result.items}
                    today={today}
                    targetGroups={targetGroups}
                    canManage={canManage}
                />
                <Pagination
                    page={result.page}
                    pageSize={result.pageSize}
                    total={result.total}
                    buildHref={(page) =>
                        buildManagerPromotionsHref({ hotelId: hotel.id }, page)
                    }
                />
            </div>
        );
    } catch (error) {
        logger.error("Manager promotions failed to load", {
            error: serializeError(error),
        });
        return <FormError message={MANAGER_PROMOTIONS_ERROR_MESSAGE} />;
    }
}
