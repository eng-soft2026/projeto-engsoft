"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { useHoldCountdown } from "../../../hooks/use-hold-countdown.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { PaymentPanel } from "../../payments/components/payment-panel.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { SEARCH_PATH } from "../../search/search-href.js";
import { HOLD_EXPIRED_MESSAGE } from "../checkout-messages.js";
import { HoldCountdown } from "./hold-countdown.jsx";

function TotalToPay({ totals }) {
    return (
        <p className="text-foreground flex justify-between gap-4 text-base font-semibold">
            <span>Total a pagar</span>
            <span>{formatPrice(totals.totalAmount)}</span>
        </p>
    );
}

function ExpiredHold() {
    return (
        <div className="flex flex-col items-start gap-2">
            <p
                role="alert"
                className="text-warning flex items-start gap-2 text-sm font-medium"
            >
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-4" />
                {HOLD_EXPIRED_MESSAGE}
            </p>
            <Link
                href={SEARCH_PATH}
                className="text-primary text-sm font-medium underline-offset-4 hover:underline"
            >
                Voltar à busca
            </Link>
        </div>
    );
}

function HeldPayment({ reservation }) {
    const { remainingMs, phase, isExpired } = useHoldCountdown(
        reservation.holdExpiresAt,
    );
    if (isExpired) {
        return <ExpiredHold />;
    }
    return (
        <>
            <HoldCountdown remainingMs={remainingMs} phase={phase} />
            <TotalToPay totals={reservation.totals} />
            <PaymentPanel reservation={reservation} />
        </>
    );
}

export function CheckoutReservationResult({ reservation }) {
    return (
        <Card className="flex flex-col gap-4">
            <p
                role="status"
                className="text-success flex items-center gap-2 text-sm font-medium"
            >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Reserva criada, aguardando pagamento
            </p>
            <CardTitle as="h2">{`Reserva ${reservation.code}`}</CardTitle>
            <p className="text-muted-foreground text-sm">
                {`${formatCalendarDate(reservation.checkIn)} a ${formatCalendarDate(reservation.checkOut)}`}
            </p>
            <ul className="flex flex-col gap-1">
                {reservation.rooms.map((room) => (
                    <li
                        key={room.id}
                        className="text-foreground flex justify-between gap-4 text-sm"
                    >
                        <span>{`Quarto ${room.roomNumber} · ${room.roomTypeName}`}</span>
                        <span>{formatPrice(room.totalPrice)}</span>
                    </li>
                ))}
            </ul>
            {reservation.holdExpiresAt ? (
                <HeldPayment reservation={reservation} />
            ) : (
                <TotalToPay totals={reservation.totals} />
            )}
        </Card>
    );
}
