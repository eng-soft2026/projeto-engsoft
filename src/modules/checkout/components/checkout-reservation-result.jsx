import { CheckCircle2 } from "lucide-react";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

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
            <p className="text-foreground flex justify-between gap-4 text-base font-semibold">
                <span>Total a pagar</span>
                <span>{formatPrice(reservation.totals.totalAmount)}</span>
            </p>
        </Card>
    );
}
