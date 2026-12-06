import Link from "next/link";
import {
    Accessibility,
    BedDouble,
    Building2,
    Clock,
    MapPin,
    Maximize,
    Users,
} from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import {
    formatArea,
    formatBeds,
    formatPrice,
} from "../../room-types/room-type-labels.js";
import { formatLocation } from "../../search/components/search-result-card.jsx";
import {
    buildHotelHref,
    formatCheckInTime,
    formatCheckOutTime,
} from "../../units/public-unit-presenter.js";
import {
    buildRoomUnitHref,
    formatGuestCapacity,
    formatNightCount,
    formatRoomTitle,
} from "../public-room-presenter.js";

const PRESERVED_STAY_PARAMS = Object.freeze(["adults", "children", "rooms"]);

export function PublicRoomHeader({ room, stayParams }) {
    return (
        <header className="flex flex-col gap-2">
            <nav
                aria-label="Hotel e unidade"
                className="text-muted-foreground flex flex-wrap gap-1 text-sm"
            >
                <Link
                    href={buildHotelHref(room.hotel.id)}
                    className="hover:underline"
                >
                    {room.hotel.name}
                </Link>
                <span aria-hidden="true">/</span>
                <Link
                    href={buildRoomUnitHref(room, stayParams)}
                    className="hover:underline"
                >
                    {room.unit.name}
                </Link>
            </nav>
            <h1 className="text-foreground text-3xl font-semibold">
                {formatRoomTitle(room)}
            </h1>
            {room.unit.address && (
                <p className="text-muted-foreground flex items-center gap-1 text-sm">
                    <MapPin aria-hidden="true" className="size-4" />
                    {formatLocation(room.unit.address)}
                </p>
            )}
        </header>
    );
}

function DetailItem({ icon: Icon, children }) {
    return (
        <li className="flex items-center gap-2">
            <Icon aria-hidden="true" className="size-4" />
            {children}
        </li>
    );
}

export function PublicRoomDetails({ room }) {
    const { roomType, unit } = room;
    return (
        <Card aria-labelledby="room-details-title">
            <CardTitle>
                <span id="room-details-title">Sobre o quarto</span>
            </CardTitle>
            {roomType.description && (
                <p className="text-foreground mt-3 text-sm whitespace-pre-line">
                    {roomType.description}
                </p>
            )}
            <ul className="text-foreground mt-3 flex flex-col gap-2 text-sm">
                <DetailItem icon={BedDouble}>
                    {roomType.beds.length > 0
                        ? formatBeds(roomType.beds)
                        : "Camas não informadas"}
                </DetailItem>
                <DetailItem icon={Users}>
                    {formatGuestCapacity(roomType.maxGuests)}
                </DetailItem>
                {roomType.areaM2 && (
                    <DetailItem icon={Maximize}>
                        {formatArea(roomType.areaM2)}
                    </DetailItem>
                )}
                <DetailItem
                    icon={Building2}
                >{`Andar ${room.floor}`}</DetailItem>
                {room.isAccessible && (
                    <DetailItem icon={Accessibility}>Acessível</DetailItem>
                )}
                <DetailItem icon={Clock}>
                    {formatCheckInTime(unit.checkInTime)}
                </DetailItem>
                <DetailItem icon={Clock}>
                    {formatCheckOutTime(unit.checkOutTime)}
                </DetailItem>
            </ul>
        </Card>
    );
}

export function PublicRoomAmenities({ amenities }) {
    return (
        <Card aria-labelledby="room-amenities-title">
            <CardTitle>
                <span id="room-amenities-title">Comodidades do quarto</span>
            </CardTitle>
            {amenities.length === 0 ? (
                <p className="text-muted-foreground mt-3 text-sm">
                    Nenhuma comodidade informada.
                </p>
            ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
                    {amenities.map((amenity) => (
                        <li key={amenity.id}>
                            <Badge tone="info">{amenity.name}</Badge>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

export function PublicRoomStayForm({ roomId, stayParams }) {
    return (
        <form
            method="get"
            action={`/rooms/${encodeURIComponent(roomId)}`}
            aria-label="Datas da estadia"
            className="flex flex-col gap-3"
        >
            <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Check-in">
                    <Input
                        type="date"
                        name="checkIn"
                        defaultValue={stayParams.checkIn ?? ""}
                        required
                    />
                </FormField>
                <FormField label="Check-out">
                    <Input
                        type="date"
                        name="checkOut"
                        defaultValue={stayParams.checkOut ?? ""}
                        required
                    />
                </FormField>
            </div>
            {PRESERVED_STAY_PARAMS.filter(
                (name) => stayParams[name] !== undefined,
            ).map((name) => (
                <input
                    key={name}
                    type="hidden"
                    name={name}
                    value={stayParams[name]}
                />
            ))}
            <Button type="submit" variant="secondary">
                Ver preço e disponibilidade
            </Button>
        </form>
    );
}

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

export function PublicRoomPriceSummary({ summary }) {
    return (
        <section
            aria-labelledby="room-price-summary-title"
            className="flex flex-col gap-2"
        >
            <h3
                id="room-price-summary-title"
                className="text-foreground text-base font-semibold"
            >
                {`Resumo de ${formatNightCount(summary.nightCount)}`}
            </h3>
            <dl className="flex flex-col gap-1">
                {summary.nightGroups.map((group) => (
                    <SummaryRow
                        key={group.price}
                        label={`${formatPrice(group.price)} × ${formatNightCount(group.nightCount)}`}
                        value={formatPrice(group.amount)}
                    />
                ))}
                {summary.nightGroups.length > 1 && (
                    <SummaryRow
                        label="Subtotal"
                        value={formatPrice(summary.subtotalAmount)}
                    />
                )}
                {summary.discountAmount && (
                    <SummaryRow
                        label="Desconto"
                        value={`- ${formatPrice(summary.discountAmount)}`}
                    />
                )}
                <SummaryRow
                    label="Taxa de serviço"
                    value={formatPrice(summary.serviceFee)}
                />
                <SummaryRow
                    label="Total"
                    value={formatPrice(summary.totalPrice)}
                    isStrong
                />
            </dl>
        </section>
    );
}

export function PublicRoomNightlyPrice({ price }) {
    return (
        <p className="text-foreground text-2xl font-semibold">
            {formatPrice(price)}
            <span className="text-muted-foreground text-sm font-normal">
                {" "}
                por noite
            </span>
        </p>
    );
}
