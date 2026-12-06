import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { joinClassNames } from "../../../utils/class-names.js";
import { buildAvailabilityCalendarHref } from "../availability-calendar-routes.js";
import {
    CALENDAR_DAY_STATES,
    formatCalendarMonthLabel,
    groupCalendarWeeks,
    listWeekdayLabels,
    shiftCalendarMonth,
} from "../calendar-days.js";

const FILTER_LINK_CLASS =
    "rounded-control focus-visible:ring-ring inline-flex h-9 items-center border px-3 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none";

const SELECTED_FILTER_LINK_CLASS =
    "border-primary bg-primary-soft text-primary";

const UNSELECTED_FILTER_LINK_CLASS =
    "border-border text-muted-foreground hover:text-foreground";

const MONTH_LINK_CLASS =
    "rounded-control border-border text-foreground hover:bg-muted focus-visible:ring-ring inline-flex h-9 w-9 items-center justify-center border focus-visible:ring-2 focus-visible:outline-none";

const STATE_LABELS = Object.freeze({
    [CALENDAR_DAY_STATES.FREE]: "Livre",
    [CALENDAR_DAY_STATES.RESERVED]: "Reservado",
    [CALENDAR_DAY_STATES.BLOCKED]: "Bloqueado",
});

const COUNT_LABELS = Object.freeze({
    [CALENDAR_DAY_STATES.FREE]: ["livre", "livres"],
    [CALENDAR_DAY_STATES.RESERVED]: ["reservado", "reservados"],
    [CALENDAR_DAY_STATES.BLOCKED]: ["bloqueado", "bloqueados"],
});

const STATE_CLASSES = Object.freeze({
    [CALENDAR_DAY_STATES.FREE]: "bg-success-soft text-success",
    [CALENDAR_DAY_STATES.RESERVED]: "bg-primary-soft text-primary",
    [CALENDAR_DAY_STATES.BLOCKED]: "bg-warning-soft text-warning",
});

const STATE_ORDER = Object.freeze([
    CALENDAR_DAY_STATES.FREE,
    CALENDAR_DAY_STATES.RESERVED,
    CALENDAR_DAY_STATES.BLOCKED,
]);

function FilterLink({ href, isSelected, children }) {
    return (
        <Link
            href={href}
            aria-current={isSelected ? "page" : undefined}
            className={joinClassNames(
                FILTER_LINK_CLASS,
                isSelected
                    ? SELECTED_FILTER_LINK_CLASS
                    : UNSELECTED_FILTER_LINK_CLASS,
            )}
        >
            {children}
        </Link>
    );
}

export function CalendarUnitSelector({
    hotelId,
    units,
    selectedUnitId,
    month,
}) {
    return (
        <nav aria-label="Unidades" className="flex flex-wrap gap-2">
            {units.map((unit) => (
                <FilterLink
                    key={unit.id}
                    href={buildAvailabilityCalendarHref(hotelId, {
                        unitId: unit.id,
                        month,
                    })}
                    isSelected={unit.id === selectedUnitId}
                >
                    {unit.isActive ? unit.name : `${unit.name} (inativa)`}
                </FilterLink>
            ))}
        </nav>
    );
}

export function CalendarRoomSelector({
    hotelId,
    unitId,
    rooms,
    selectedRoomId,
    month,
}) {
    return (
        <nav aria-label="Quartos" className="flex flex-wrap gap-2">
            <FilterLink
                href={buildAvailabilityCalendarHref(hotelId, { unitId, month })}
                isSelected={!selectedRoomId}
            >
                Todos os quartos
            </FilterLink>
            {rooms.map((room) => (
                <FilterLink
                    key={room.id}
                    href={buildAvailabilityCalendarHref(hotelId, {
                        unitId,
                        roomId: room.id,
                        month,
                    })}
                    isSelected={room.id === selectedRoomId}
                >
                    Quarto {room.number}
                </FilterLink>
            ))}
        </nav>
    );
}

function CalendarLegend() {
    return (
        <ul aria-label="Legenda" className="flex flex-wrap gap-3 text-sm">
            {STATE_ORDER.map((state) => (
                <li key={state} className="flex items-center gap-2">
                    <span
                        aria-hidden="true"
                        className={joinClassNames(
                            "h-3 w-3 rounded-full",
                            STATE_CLASSES[state],
                        )}
                    />
                    <span className="text-muted-foreground">
                        {STATE_LABELS[state]}
                    </span>
                </li>
            ))}
        </ul>
    );
}

function describeRoomDay(roomDay) {
    if (roomDay.reservationCode) {
        return `Reserva ${roomDay.reservationCode}`;
    }
    if (roomDay.blockReason) {
        return roomDay.blockReason;
    }
    return STATE_LABELS[roomDay.state];
}

function RoomDayContent({ roomDay }) {
    return (
        <span
            className={joinClassNames(
                "rounded-control truncate px-1.5 py-0.5 text-xs font-medium",
                STATE_CLASSES[roomDay.state],
            )}
            title={describeRoomDay(roomDay)}
        >
            {STATE_LABELS[roomDay.state]}
        </span>
    );
}

function describeCount(state, count) {
    const [singular, plural] = COUNT_LABELS[state];
    return `${count} ${count === 1 ? singular : plural}`;
}

function UnitDayContent({ counts }) {
    return (
        <ul className="flex flex-col gap-0.5 text-xs">
            {STATE_ORDER.filter((state) => counts[state] > 0).map((state) => (
                <li
                    key={state}
                    className={joinClassNames(
                        "rounded-control px-1.5 py-0.5 font-medium",
                        STATE_CLASSES[state],
                    )}
                >
                    {describeCount(state, counts[state])}
                </li>
            ))}
        </ul>
    );
}

function CalendarDayCell({ day, selectedRoomId }) {
    const roomDay = selectedRoomId
        ? day.rooms.find((room) => room.roomId === selectedRoomId)
        : null;
    return (
        <td
            className={joinClassNames(
                "border-border h-24 border p-1.5 align-top",
                day.isCurrentMonth ? "bg-surface" : "bg-muted",
            )}
        >
            <div className="flex flex-col gap-1">
                <time
                    dateTime={day.date}
                    className={joinClassNames(
                        "text-xs font-medium",
                        day.isToday ? "text-primary" : "text-muted-foreground",
                    )}
                >
                    {day.dayOfMonth}
                    {day.isToday && <span className="sr-only"> (hoje)</span>}
                </time>
                {roomDay ? (
                    <RoomDayContent roomDay={roomDay} />
                ) : (
                    <UnitDayContent counts={day.counts} />
                )}
            </div>
        </td>
    );
}

export function AvailabilityCalendar({ hotelId, unitId, roomId, month, days }) {
    const monthLabel = formatCalendarMonthLabel(month);
    return (
        <section className="flex flex-col gap-3" aria-label="Calendário">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Link
                        href={buildAvailabilityCalendarHref(hotelId, {
                            unitId,
                            roomId,
                            month: shiftCalendarMonth(month, -1),
                        })}
                        aria-label="Mês anterior"
                        className={MONTH_LINK_CLASS}
                    >
                        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                    </Link>
                    <h3 className="text-foreground min-w-40 text-center font-semibold capitalize">
                        {monthLabel}
                    </h3>
                    <Link
                        href={buildAvailabilityCalendarHref(hotelId, {
                            unitId,
                            roomId,
                            month: shiftCalendarMonth(month, 1),
                        })}
                        aria-label="Próximo mês"
                        className={MONTH_LINK_CLASS}
                    >
                        <ChevronRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                </div>
                <CalendarLegend />
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[42rem] table-fixed border-collapse">
                    <caption className="sr-only">
                        Disponibilidade de {monthLabel}
                    </caption>
                    <thead>
                        <tr>
                            {listWeekdayLabels().map((label) => (
                                <th
                                    key={label}
                                    scope="col"
                                    className="text-muted-foreground py-2 text-xs font-medium capitalize"
                                >
                                    {label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {groupCalendarWeeks(days).map((week) => (
                            <tr key={week[0].date}>
                                {week.map((day) => (
                                    <CalendarDayCell
                                        key={day.date}
                                        day={day}
                                        selectedRoomId={roomId}
                                    />
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
