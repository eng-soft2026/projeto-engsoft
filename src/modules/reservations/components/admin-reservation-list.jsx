import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    buildAdminReservationHref,
    buildAdminReservationsHref,
} from "../admin-reservation-filters.js";
import {
    formatRoomCount,
    getReservationStatusLabel,
    getReservationStatusTone,
} from "../reservation-labels.js";

function AdminReservationItem({ reservation, now }) {
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
                <Link
                    href={buildAdminReservationHref(reservation.id)}
                    className="text-foreground hover:text-primary focus-visible:ring-ring rounded-control font-medium focus-visible:ring-2 focus-visible:outline-none"
                >
                    Reserva {reservation.code}
                </Link>
                <p className="text-muted-foreground text-sm">
                    {reservation.hotel?.name ?? "Hotel indisponível"}
                    {reservation.unit && ` · ${reservation.unit.name}`}
                </p>
                <p className="text-muted-foreground text-sm">
                    {formatCalendarDate(reservation.checkIn)} a{" "}
                    {formatCalendarDate(reservation.checkOut)} ·{" "}
                    {formatRoomCount(reservation.roomCount)} · Cliente{" "}
                    {reservation.customer.name}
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

export function AdminReservationList({
    items,
    filters,
    page,
    pageSize,
    total,
    now,
}) {
    if (total === 0) {
        return (
            <EmptyState
                icon={CalendarDays}
                title="Nenhuma reserva encontrada"
                description="Ajuste os filtros para ver outras reservas."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-muted-foreground text-sm">
                {total === 1
                    ? "1 reserva encontrada"
                    : `${total} reservas encontradas`}
            </p>
            <ul className="flex flex-col gap-3">
                {items.map((reservation) => (
                    <AdminReservationItem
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
                    buildAdminReservationsHref(filters, target)
                }
            />
        </div>
    );
}
