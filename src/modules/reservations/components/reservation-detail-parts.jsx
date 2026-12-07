import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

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

export function AmountList({ amounts, totalLabel, total }) {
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

export function StayCard({ reservation }) {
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

export function GuestList({ guests, isBirthDateVisible = false }) {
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
                    {isBirthDateVisible && guest.birthDate && (
                        <span className="text-muted-foreground">
                            {" "}
                            · nascimento em{" "}
                            {formatCalendarDate(guest.birthDate)}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
