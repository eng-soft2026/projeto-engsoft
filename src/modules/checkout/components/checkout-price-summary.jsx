import { CardTitle } from "../../../components/ui/card.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatNightCount } from "../../rooms/room-labels.js";

function SummaryRow({ label, value, isStrong = false }) {
    return (
        <div
            className={
                isStrong
                    ? "text-foreground flex justify-between gap-4 text-base font-semibold"
                    : "text-foreground flex justify-between gap-4 text-sm"
            }
        >
            <dt>{label}</dt>
            <dd>{value}</dd>
        </div>
    );
}

function DiscountRow({ amount, promotionName = null }) {
    if (!amount) {
        return null;
    }
    return (
        <SummaryRow
            label={promotionName ? `Desconto (${promotionName})` : "Desconto"}
            value={`- ${formatPrice(amount)}`}
        />
    );
}

function RoomPriceLines({ room }) {
    return (
        <div className="flex flex-col gap-1">
            <p className="text-foreground text-sm font-medium">
                {`Quarto ${room.number} · ${room.roomTypeName}`}
            </p>
            <dl className="flex flex-col gap-1">
                {room.nightGroups.map((group) => (
                    <SummaryRow
                        key={group.price}
                        label={`${formatPrice(group.price)} × ${formatNightCount(group.nightCount)}`}
                        value={formatPrice(group.amount)}
                    />
                ))}
                <DiscountRow
                    amount={room.discountAmount}
                    promotionName={room.promotionName}
                />
                <SummaryRow
                    label="Taxa de serviço"
                    value={formatPrice(room.serviceFee)}
                />
                <SummaryRow
                    label="Total do quarto"
                    value={formatPrice(room.totalPrice)}
                />
            </dl>
        </div>
    );
}

export function CheckoutPriceSummary({ nightCount, rooms, totals }) {
    return (
        <section
            aria-labelledby="checkout-price-summary-title"
            className="flex flex-col gap-4"
        >
            <CardTitle as="h2">
                <span id="checkout-price-summary-title">
                    {`Resumo de ${formatNightCount(nightCount)}`}
                </span>
            </CardTitle>
            {rooms.map((room) => (
                <RoomPriceLines key={room.id} room={room} />
            ))}
            <dl className="border-border flex flex-col gap-1 border-t pt-3">
                <SummaryRow
                    label="Subtotal"
                    value={formatPrice(totals.subtotalAmount)}
                />
                <DiscountRow amount={totals.discountAmount} />
                <SummaryRow
                    label="Taxa de serviço"
                    value={formatPrice(totals.serviceFee)}
                />
                <SummaryRow
                    label="Total"
                    value={formatPrice(totals.totalAmount)}
                    isStrong
                />
            </dl>
        </section>
    );
}
