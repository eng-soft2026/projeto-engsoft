import Link from "next/link";
import { Building2 } from "lucide-react";
import { Card } from "../../../../../../components/ui/card.jsx";
import { EmptyState } from "../../../../../../components/ui/empty-state.jsx";
import { MAX_PAGE_SIZE } from "../../../../../../constants/pagination.js";
import { BUSINESS_TIME_ZONE } from "../../../../../../constants/time-zone.js";
import { USER_ROLES } from "../../../../../../constants/user-roles.js";
import {
    buildCalendarDays,
    getCalendarGridRange,
    getCalendarMonth,
    isValidCalendarMonth,
} from "../../../../../../modules/availability/calendar-days.js";
import { AvailabilityBlocksPanel } from "../../../../../../modules/availability/components/availability-blocks-panel.jsx";
import {
    AvailabilityCalendar,
    CalendarRoomSelector,
    CalendarUnitSelector,
} from "../../../../../../modules/availability/components/availability-calendar.jsx";
import { requirePageRole } from "../../../../../../modules/auth/guards.js";
import { canOperateHotel } from "../../../../../../modules/hotels/hotel-status-machine.js";
import { buildManagedHotelHref } from "../../../../../../modules/hotels/managed-hotel-routes.js";
import { availabilityBlockService } from "../../../../../../services/availability-block-service.js";
import { unitService } from "../../../../../../services/unit-service.js";
import { getCalendarDateInTimeZone } from "../../../../../../utils/calendar-date.js";
import { loadManagedHotel } from "../load-managed-hotel.js";

export const metadata = {
    title: "Calendário de disponibilidade | Reserva de Hotéis",
};

const ALL_UNITS_PAGE = Object.freeze({ page: 1, pageSize: MAX_PAGE_SIZE });

function selectUnit(units, unitId) {
    return units.find((unit) => unit.id === unitId) ?? units[0];
}

function selectMonth(month, today) {
    if (isValidCalendarMonth(month)) {
        return month;
    }
    return getCalendarMonth(today);
}

function selectRoomId(rooms, roomId) {
    return rooms.some((room) => room.id === roomId) ? roomId : undefined;
}

function listVisibleBlocks(calendar, roomId) {
    const roomBlocks = roomId
        ? calendar.roomBlocks.filter((block) => block.roomId === roomId)
        : calendar.roomBlocks;
    return [...calendar.unitBlocks, ...roomBlocks].sort((left, right) =>
        left.startDate.localeCompare(right.startDate),
    );
}

function NoUnitsState({ hotelId }) {
    return (
        <EmptyState
            icon={Building2}
            title="Nenhuma unidade cadastrada"
            description="O calendário mostra os quartos de uma unidade. Cadastre uma unidade e seus quartos primeiro."
            action={
                <Link
                    href={buildManagedHotelHref(hotelId, "units")}
                    className="text-primary text-sm font-medium hover:underline"
                >
                    Ir para unidades
                </Link>
            }
        />
    );
}

export default async function AvailabilityCalendarPage({
    params,
    searchParams,
}) {
    const { id } = await params;
    const hotel = await loadManagedHotel(id);
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const query = await searchParams;
    const { items: units } = await unitService.listUnits(
        manager,
        hotel.id,
        ALL_UNITS_PAGE,
    );
    const unit = selectUnit(units, query.unit);
    const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    const month = selectMonth(query.month, today);
    const range = getCalendarGridRange(month);
    const calendar = unit
        ? await availabilityBlockService.getUnitCalendar(manager, unit.id, {
              from: range.from,
              to: range.to,
          })
        : null;
    const roomId = calendar ? selectRoomId(calendar.rooms, query.room) : null;

    return (
        <div className="flex max-w-5xl flex-col gap-4">
            <header className="flex flex-col gap-1">
                <h2 className="text-foreground text-lg font-semibold">
                    Calendário de disponibilidade
                </h2>
                <p className="text-muted-foreground text-sm">
                    Noites reservadas, bloqueadas e livres por unidade e quarto.
                    O dia do check-out fica livre para um novo check-in.
                </p>
            </header>
            {!unit && <NoUnitsState hotelId={hotel.id} />}
            {calendar && (
                <>
                    <CalendarUnitSelector
                        hotelId={hotel.id}
                        units={units}
                        selectedUnitId={unit.id}
                        month={month}
                    />
                    {calendar.rooms.length > 0 && (
                        <CalendarRoomSelector
                            hotelId={hotel.id}
                            unitId={unit.id}
                            rooms={calendar.rooms}
                            selectedRoomId={roomId}
                            month={month}
                        />
                    )}
                    <Card>
                        <AvailabilityCalendar
                            hotelId={hotel.id}
                            unitId={unit.id}
                            roomId={roomId}
                            month={month}
                            days={buildCalendarDays(range, calendar)}
                        />
                    </Card>
                    <Card>
                        <AvailabilityBlocksPanel
                            unitId={unit.id}
                            rooms={calendar.rooms}
                            blocks={listVisibleBlocks(calendar, roomId)}
                            today={calendar.today}
                            canOperate={canOperateHotel(hotel.status)}
                            selectedRoomId={roomId}
                        />
                    </Card>
                </>
            )}
        </div>
    );
}
