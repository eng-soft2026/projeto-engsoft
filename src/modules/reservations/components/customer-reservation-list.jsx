import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { joinClassNames } from "../../../utils/class-names.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    buildReservationHref,
    buildReservationsHref,
    formatRoomCount,
    getReservationStatusLabel,
    getReservationStatusTone,
    RESERVATION_TAB_OPTIONS,
} from "../reservation-labels.js";

const TAB_LINK_CLASS =
    "rounded-control focus-visible:ring-ring inline-flex h-9 items-center px-3 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none";

export function ReservationTabsNav({ tab }) {
    return (
        <nav aria-label="Filtrar reservas">
            <ul className="flex flex-wrap gap-2">
                {RESERVATION_TAB_OPTIONS.map(({ value, label }) => {
                    const isCurrent = value === tab;
                    return (
                        <li key={value}>
                            <Link
                                href={buildReservationsHref({ tab: value })}
                                aria-current={isCurrent ? "page" : undefined}
                                className={joinClassNames(
                                    TAB_LINK_CLASS,
                                    isCurrent
                                        ? "bg-primary text-primary-foreground"
                                        : "border-border bg-surface text-foreground hover:bg-muted border",
                                )}
                            >
                                {label}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}

function describePlace(reservation) {
    if (!reservation.hotel || !reservation.unit) {
        return "Hotel indisponível";
    }
    return `${reservation.hotel.name} · ${reservation.unit.name}`;
}

function CustomerReservationItem({ reservation, now }) {
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
                <Link
                    href={buildReservationHref(reservation.id)}
                    className="text-foreground hover:text-primary focus-visible:ring-ring rounded-control font-medium focus-visible:ring-2 focus-visible:outline-none"
                >
                    {describePlace(reservation)}
                </Link>
                <p className="text-muted-foreground text-sm">
                    {formatCalendarDate(reservation.checkIn)} a{" "}
                    {formatCalendarDate(reservation.checkOut)} ·{" "}
                    {formatRoomCount(reservation.roomCount)} · Código{" "}
                    {reservation.code}
                </p>
            </div>
            <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                <Badge tone={getReservationStatusTone(reservation, now)}>
                    {getReservationStatusLabel(reservation, now)}
                </Badge>
                <span className="text-foreground text-sm font-semibold">
                    {formatPrice(reservation.totalAmount)}
                </span>
            </div>
        </li>
    );
}

export function CustomerReservationList({
    items,
    tab,
    page,
    pageSize,
    total,
    now,
}) {
    if (total === 0) {
        const option = RESERVATION_TAB_OPTIONS.find(
            ({ value }) => value === tab,
        );
        return (
            <EmptyState
                icon={CalendarDays}
                title={option.emptyTitle}
                description={option.emptyDescription}
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((reservation) => (
                    <CustomerReservationItem
                        key={reservation.id}
                        reservation={reservation}
                        now={now}
                    />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(target) =>
                    buildReservationsHref({ tab, page: target })
                }
            />
        </div>
    );
}
