import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import {
    formatInstallments,
    getPaymentMethodLabel,
    getPaymentStatusLabel,
    getPaymentStatusTone,
    getRefundStatusLabel,
    getRefundStatusTone,
} from "../../payments/admin-payment-filters.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatNightCount } from "../../rooms/room-labels.js";
import { ADMIN_RESERVATIONS_PATH } from "../admin-reservation-filters.js";
import {
    canChangeReservation,
    listStayChangeRefunds,
    toChangeRooms,
} from "../reservation-actions.js";
import {
    formatDateTime,
    getReservationRoomStatusLabel,
    getReservationStatusLabel,
    getReservationStatusTone,
} from "../reservation-labels.js";
import { ChangeReservationPanel } from "./change-reservation-panel.jsx";
import {
    AmountList,
    GuestList,
    StayCard,
} from "./reservation-detail-parts.jsx";

function CustomerCard({ customer }) {
    return (
        <Card className="flex flex-col gap-3">
            <CardTitle>Cliente</CardTitle>
            {customer ? (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                        <dt className="text-muted-foreground">Nome</dt>
                        <dd className="text-foreground">{customer.name}</dd>
                    </div>
                    <div className="flex flex-col gap-1">
                        <dt className="text-muted-foreground">E-mail</dt>
                        <dd className="text-foreground">{customer.email}</dd>
                    </div>
                </dl>
            ) : (
                <p className="text-muted-foreground text-sm">
                    Cliente indisponível.
                </p>
            )}
        </Card>
    );
}

function ReservationRoomItem({ room }) {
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
        </li>
    );
}

function RefundList({ refunds }) {
    if (refunds.length === 0) {
        return null;
    }
    return (
        <ul aria-label="Reembolsos" className="flex flex-col gap-2">
            {refunds.map((refund) => (
                <li
                    key={refund.id}
                    className="rounded-control bg-muted flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                    <span className="text-foreground">
                        Reembolso do quarto {refund.roomNumber} ·{" "}
                        {formatPrice(refund.amount)}
                    </span>
                    <span className="flex items-center gap-2">
                        <span className="text-muted-foreground text-xs">
                            {formatDateTime(refund.updatedAt)}
                        </span>
                        <Badge tone={getRefundStatusTone(refund.status)}>
                            {getRefundStatusLabel(refund.status)}
                        </Badge>
                    </span>
                </li>
            ))}
        </ul>
    );
}

function PaymentItem({ payment }) {
    return (
        <li className="border-border flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                    <p className="text-foreground font-medium">
                        {getPaymentMethodLabel(payment.method)} ·{" "}
                        {formatPrice(payment.amount)}{" "}
                        {formatInstallments(payment.installments)}
                    </p>
                    <p className="text-muted-foreground text-sm">
                        Criado em {formatDateTime(payment.createdAt)}
                    </p>
                </div>
                <Badge tone={getPaymentStatusTone(payment.status)}>
                    {getPaymentStatusLabel(payment.status)}
                </Badge>
            </div>
            <RefundList refunds={payment.refunds} />
        </li>
    );
}

function PaymentsCard({ reservation, payments }) {
    return (
        <Card className="flex flex-col gap-4">
            <CardTitle>Pagamentos e reembolsos</CardTitle>
            {payments.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                    Nenhum pagamento registrado.
                </p>
            ) : (
                <ul className="flex flex-col gap-4">
                    {payments.map((payment) => (
                        <PaymentItem key={payment.id} payment={payment} />
                    ))}
                </ul>
            )}
            <AmountList
                amounts={reservation.totals}
                totalLabel="Total da reserva"
                total={reservation.totals.totalAmount}
            />
        </Card>
    );
}

function AdminChangeSection({ reservation, now }) {
    if (!canChangeReservation(reservation, now)) {
        return (
            <Card className="flex flex-col gap-2">
                <CardTitle>Alterar reserva</CardTitle>
                <p className="text-muted-foreground text-sm">
                    Só reservas confirmadas ou parcialmente canceladas podem ser
                    alteradas, até 24 horas antes do check-in.
                </p>
            </Card>
        );
    }
    return (
        <ChangeReservationPanel
            reservationId={reservation.id}
            endpoint={`/api/admin/reservations/${reservation.id}`}
            rooms={toChangeRooms(reservation)}
            checkIn={reservation.checkIn}
            checkOut={reservation.checkOut}
            refunds={listStayChangeRefunds(reservation)}
            isReasonRequired
        />
    );
}

export function AdminReservationDetail({
    reservation,
    customer,
    payments,
    now,
}) {
    return (
        <div className="flex flex-col gap-6">
            <Link
                href={ADMIN_RESERVATIONS_PATH}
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
                        {` · reservada em ${formatDateTime(reservation.createdAt)}`}
                    </p>
                </div>
                <Badge tone={getReservationStatusTone(reservation, now)}>
                    {getReservationStatusLabel(reservation, now)}
                </Badge>
            </header>
            <CustomerCard customer={customer} />
            <StayCard reservation={reservation} />
            <Card className="flex flex-col gap-4">
                <CardTitle>Quartos</CardTitle>
                <ul className="flex flex-col gap-4">
                    {reservation.rooms.map((room) => (
                        <ReservationRoomItem key={room.id} room={room} />
                    ))}
                </ul>
            </Card>
            <PaymentsCard reservation={reservation} payments={payments} />
            <AdminChangeSection reservation={reservation} now={now} />
        </div>
    );
}
