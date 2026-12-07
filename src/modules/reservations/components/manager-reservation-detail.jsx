import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatNightCount } from "../../rooms/room-labels.js";
import { RESERVATION_ROOM_STATUSES } from "../../../constants/reservation-statuses.js";
import { MANAGER_RESERVATIONS_PATH } from "../manager-reservation-filters.js";
import {
    canCancelRoom,
    canCompleteReservation,
    canManagerCancelRoom,
    canMarkNoShow,
    hasStayOutcomeStatus,
} from "../reservation-actions.js";
import {
    formatDateTime,
    getReservationRoomStatusLabel,
    getReservationStatusLabel,
    getReservationStatusTone,
} from "../reservation-labels.js";
import {
    AmountList,
    GuestList,
    StayCard,
} from "./reservation-detail-parts.jsx";
import { CancelRoomButton } from "./cancel-room-button.jsx";
import {
    STAY_OUTCOME_ACTIONS,
    StayOutcomeButton,
} from "./stay-outcome-button.jsx";

export function describeManagerCancellation(room) {
    if (room.status === RESERVATION_ROOM_STATUSES.CONFIRMED) {
        return `O cliente receberá o reembolso integral de ${formatPrice(room.totalPrice)}.`;
    }
    return "Este quarto ainda não foi pago, então não há valor a reembolsar.";
}

function RoomCancellation({ reservation, room, now }) {
    if (!canCancelRoom(reservation, room)) {
        return null;
    }
    const isAllowed = canManagerCancelRoom(reservation, room, now);
    return (
        <div className="flex flex-col gap-1">
            <CancelRoomButton
                reservationId={reservation.id}
                room={room}
                description={describeManagerCancellation(room)}
                isDisabled={!isAllowed}
            />
            {!isAllowed && (
                <p className="text-muted-foreground text-xs">
                    O gestor só pode cancelar até 48 horas antes do check-in.
                </p>
            )}
        </div>
    );
}

function StayOutcomeCard({ reservation, now }) {
    if (!hasStayOutcomeStatus(reservation)) {
        return null;
    }
    return (
        <Card className="flex flex-col gap-3">
            <CardTitle>Estadia</CardTitle>
            <p className="text-muted-foreground text-sm">
                O no-show fica disponível a partir do horário de check-in e a
                conclusão a partir do horário de check-out.
            </p>
            <div className="flex flex-wrap gap-2">
                <StayOutcomeButton
                    reservationId={reservation.id}
                    action={STAY_OUTCOME_ACTIONS.NO_SHOW}
                    isDisabled={!canMarkNoShow(reservation, now)}
                />
                <StayOutcomeButton
                    reservationId={reservation.id}
                    action={STAY_OUTCOME_ACTIONS.COMPLETE}
                    isDisabled={!canCompleteReservation(reservation, now)}
                />
            </div>
        </Card>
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
                <GuestList guests={room.guests} isBirthDateVisible />
            </div>
            <AmountList
                amounts={room}
                totalLabel="Total do quarto"
                total={room.totalPrice}
            />
            <RoomCancellation reservation={reservation} room={room} now={now} />
        </li>
    );
}

function PaymentCard({ reservation, now }) {
    return (
        <Card className="flex flex-col gap-3">
            <CardTitle>Pagamento</CardTitle>
            <dl className="flex flex-col gap-1 text-sm">
                <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">Situação</dt>
                    <dd className="text-foreground">
                        {getReservationStatusLabel(reservation, now)}
                    </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">Reservada em</dt>
                    <dd className="text-foreground">
                        {formatDateTime(reservation.createdAt)}
                    </dd>
                </div>
            </dl>
            <AmountList
                amounts={reservation.totals}
                totalLabel="Total da reserva"
                total={reservation.totals.totalAmount}
            />
        </Card>
    );
}

export function ManagerReservationDetail({ reservation, now }) {
    return (
        <div className="flex flex-col gap-6">
            <Link
                href={MANAGER_RESERVATIONS_PATH}
                className="text-primary focus-visible:ring-ring rounded-control inline-flex w-fit items-center gap-1 text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Reservas
            </Link>
            <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <h1 className="text-foreground text-2xl font-semibold">
                        Reserva {reservation.code}
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        {reservation.hotel?.name ?? "Hotel indisponível"}
                        {reservation.unit && ` · ${reservation.unit.name}`}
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
            <StayOutcomeCard reservation={reservation} now={now} />
            <PaymentCard reservation={reservation} now={now} />
        </div>
    );
}
