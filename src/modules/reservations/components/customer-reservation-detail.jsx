import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatNightCount } from "../../rooms/room-labels.js";
import {
    buildReservationsHref,
    describeCancellationPolicy,
    getReservationRoomStatusLabel,
    getReservationStatusLabel,
    getReservationStatusTone,
    isReservationActive,
} from "../reservation-labels.js";
import {
    canCancelRoom,
    canChangeReservation,
    getRefundPreview,
    listStayChangeRefunds,
    resolveCheckInAt,
    toChangeRooms,
} from "../reservation-actions.js";
import { DEFAULT_RESERVATION_TAB } from "../reservation-tabs.js";
import { CancelRoomButton } from "./cancel-room-button.jsx";
import { ChangeReservationPanel } from "./change-reservation-panel.jsx";

const ZERO_AMOUNT = "0.00";

function AmountRow({ label, value, isEmphasized = false }) {
    return (
        <div className="flex items-center justify-between gap-4 text-sm">
            <dt
                className={
                    isEmphasized
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground"
                }
            >
                {label}
            </dt>
            <dd
                className={
                    isEmphasized
                        ? "text-foreground font-semibold"
                        : "text-foreground"
                }
            >
                {value}
            </dd>
        </div>
    );
}

function AmountList({ amounts, totalLabel, total }) {
    return (
        <dl className="flex flex-col gap-1">
            <AmountRow
                label="Diárias"
                value={formatPrice(amounts.subtotalAmount)}
            />
            {amounts.discountAmount !== ZERO_AMOUNT && (
                <AmountRow
                    label="Desconto"
                    value={`- ${formatPrice(amounts.discountAmount)}`}
                />
            )}
            <AmountRow
                label="Taxa de serviço"
                value={formatPrice(amounts.serviceFee)}
            />
            <AmountRow
                label={totalLabel}
                value={formatPrice(total)}
                isEmphasized
            />
        </dl>
    );
}

function StayCard({ reservation }) {
    const { unit } = reservation;
    return (
        <Card className="flex flex-col gap-3">
            <CardTitle>Estadia</CardTitle>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                    <dt className="text-muted-foreground">Check-in</dt>
                    <dd className="text-foreground">
                        {formatCalendarDate(reservation.checkIn)}
                        {unit && ` a partir das ${unit.checkInTime}`}
                    </dd>
                </div>
                <div className="flex flex-col gap-1">
                    <dt className="text-muted-foreground">Check-out</dt>
                    <dd className="text-foreground">
                        {formatCalendarDate(reservation.checkOut)}
                        {unit && ` até as ${unit.checkOutTime}`}
                    </dd>
                </div>
            </dl>
        </Card>
    );
}

function GuestList({ guests }) {
    if (guests.length === 0) {
        return (
            <p className="text-muted-foreground text-sm">
                Nenhum hóspede informado.
            </p>
        );
    }

    return (
        <ul className="flex flex-col gap-1 text-sm">
            {guests.map((guest) => (
                <li key={guest.id} className="text-foreground">
                    {guest.fullName}
                </li>
            ))}
        </ul>
    );
}

function RoomCancelAction({ reservation, room, now }) {
    const checkInAt = resolveCheckInAt(reservation.cancellationPolicy);
    if (
        !checkInAt ||
        !isReservationActive(reservation, now) ||
        !canCancelRoom(reservation, room)
    ) {
        return null;
    }

    return (
        <CancelRoomButton
            reservationId={reservation.id}
            room={{ id: room.id, roomNumber: room.roomNumber }}
            preview={getRefundPreview({ checkInAt, now, room })}
        />
    );
}

function ReservationRoomItem({ reservation, room, now }) {
    return (
        <li className="border-border flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                    <h3 className="text-foreground font-medium">
                        Quarto {room.roomNumber} · {room.roomTypeName}
                    </h3>
                    <p className="text-muted-foreground text-sm">
                        {formatNightCount(room.nights.length)} ·{" "}
                        {formatPrice(room.basePrice)} por noite
                    </p>
                </div>
                <Badge>{getReservationRoomStatusLabel(room.status)}</Badge>
            </div>
            <div className="flex flex-col gap-1">
                <h4 className="text-muted-foreground text-xs font-medium uppercase">
                    Hóspedes
                </h4>
                <GuestList guests={room.guests} />
            </div>
            <AmountList
                amounts={room}
                totalLabel="Total do quarto"
                total={room.totalPrice}
            />
            <RoomCancelAction reservation={reservation} room={room} now={now} />
        </li>
    );
}

function CancellationPolicyCard({ reservation, now }) {
    if (
        !reservation.cancellationPolicy ||
        !isReservationActive(reservation, now)
    ) {
        return null;
    }

    return (
        <Card className="flex flex-col gap-2">
            <CardTitle>Política de cancelamento</CardTitle>
            <p className="text-foreground text-sm">
                {describeCancellationPolicy(reservation.cancellationPolicy)}
            </p>
        </Card>
    );
}

export function CustomerReservationDetail({ reservation, now }) {
    return (
        <div className="flex flex-col gap-6">
            <Link
                href={buildReservationsHref({ tab: DEFAULT_RESERVATION_TAB })}
                className="text-primary focus-visible:ring-ring rounded-control inline-flex w-fit items-center gap-1 text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Minhas reservas
            </Link>
            <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <h1 className="text-foreground text-2xl font-semibold">
                        {reservation.hotel?.name ?? "Reserva"}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {reservation.unit && `${reservation.unit.name} · `}
                        Código {reservation.code}
                    </p>
                </div>
                <Badge tone={getReservationStatusTone(reservation, now)}>
                    {getReservationStatusLabel(reservation, now)}
                </Badge>
            </header>
            <StayCard reservation={reservation} />
            <Card className="flex flex-col gap-4">
                <CardTitle>Quartos</CardTitle>
                <ul className="flex flex-col gap-4">
                    {reservation.rooms.map((room) => (
                        <ReservationRoomItem
                            key={room.id}
                            reservation={reservation}
                            room={room}
                            now={now}
                        />
                    ))}
                </ul>
            </Card>
            <Card className="flex flex-col gap-3">
                <CardTitle>Valores</CardTitle>
                <AmountList
                    amounts={reservation.totals}
                    totalLabel="Total da reserva"
                    total={reservation.totals.totalAmount}
                />
            </Card>
            <CancellationPolicyCard reservation={reservation} now={now} />
            {canChangeReservation(reservation, now) && (
                <ChangeReservationPanel
                    reservationId={reservation.id}
                    rooms={toChangeRooms(reservation)}
                    checkIn={reservation.checkIn}
                    checkOut={reservation.checkOut}
                    refunds={listStayChangeRefunds(reservation)}
                />
            )}
        </div>
    );
}
