import Link from "next/link";
import {
    Accessibility,
    BedDouble,
    Clock,
    Mail,
    MapPin,
    Phone,
} from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { formatLocation } from "../../search/components/search-result-card.jsx";
import {
    buildHotelHref,
    buildRoomHref,
    formatCheckInTime,
    formatCheckOutTime,
    formatStreetAddress,
    formatZipCode,
    presentPhones,
} from "../public-unit-presenter.js";
import { PublicUnitMap } from "./public-unit-map.jsx";

export function PublicUnitHeader({ unit }) {
    return (
        <header className="flex flex-col gap-2">
            <Link
                href={buildHotelHref(unit.hotel.id)}
                className="text-muted-foreground text-sm hover:underline"
            >
                {unit.hotel.name}
            </Link>
            <h1 className="text-foreground text-3xl font-semibold">
                {unit.name}
            </h1>
            {unit.address && (
                <p className="text-muted-foreground flex items-center gap-1 text-sm">
                    <MapPin aria-hidden="true" className="size-4" />
                    {formatLocation(unit.address)}
                </p>
            )}
        </header>
    );
}

export function PublicUnitContact({ unit }) {
    const phones = presentPhones(unit.phones);
    return (
        <Card aria-labelledby="unit-contact-title">
            <CardTitle>
                <span id="unit-contact-title">Contato e horários</span>
            </CardTitle>
            <ul className="text-foreground mt-3 flex flex-col gap-2 text-sm">
                <li className="flex items-center gap-2">
                    <Clock aria-hidden="true" className="size-4" />
                    {formatCheckInTime(unit.checkInTime)}
                </li>
                <li className="flex items-center gap-2">
                    <Clock aria-hidden="true" className="size-4" />
                    {formatCheckOutTime(unit.checkOutTime)}
                </li>
                {phones.map((phone) => (
                    <li key={phone.id} className="flex items-center gap-2">
                        <Phone aria-hidden="true" className="size-4" />
                        <a href={phone.href} className="hover:underline">
                            {phone.label}
                        </a>
                    </li>
                ))}
                {unit.email && (
                    <li className="flex items-center gap-2">
                        <Mail aria-hidden="true" className="size-4" />
                        <a
                            href={`mailto:${unit.email}`}
                            className="hover:underline"
                        >
                            {unit.email}
                        </a>
                    </li>
                )}
            </ul>
        </Card>
    );
}

export function PublicUnitAmenities({ amenities }) {
    return (
        <Card aria-labelledby="unit-amenities-title">
            <CardTitle>
                <span id="unit-amenities-title">Comodidades da unidade</span>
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

export function PublicUnitLocation({ unitId, address, coordinates }) {
    return (
        <section
            aria-labelledby="unit-location-title"
            className="flex flex-col gap-3"
        >
            <h2
                id="unit-location-title"
                className="text-foreground text-xl font-semibold"
            >
                Localização
            </h2>
            {address && (
                <address className="text-foreground text-sm not-italic">
                    {formatStreetAddress(address)}
                    <br />
                    {formatLocation(address)}
                    {` · CEP ${formatZipCode(address.zipCode)}`}
                </address>
            )}
            {coordinates ? (
                <PublicUnitMap unitId={unitId} coordinates={coordinates} />
            ) : (
                <p className="text-muted-foreground text-sm">
                    Mapa indisponível para esta unidade.
                </p>
            )}
        </section>
    );
}

function formatGuests(maxGuests) {
    return maxGuests === 1 ? "Até 1 hóspede" : `Até ${maxGuests} hóspedes`;
}

function RoomsNotice({ hasDates, stayError }) {
    if (stayError) {
        return (
            <p role="alert" className="text-danger text-sm">
                {stayError}
            </p>
        );
    }
    if (hasDates) {
        return null;
    }
    return (
        <p className="text-muted-foreground text-sm">
            Informe as datas na busca para ver só os quartos disponíveis.
        </p>
    );
}

export function PublicUnitRooms({ rooms, stayParams, hasDates, stayError }) {
    return (
        <section
            aria-labelledby="unit-rooms-title"
            className="flex flex-col gap-4"
        >
            <h2
                id="unit-rooms-title"
                className="text-foreground text-xl font-semibold"
            >
                {hasDates ? "Quartos disponíveis" : "Quartos"}
            </h2>
            <RoomsNotice hasDates={hasDates} stayError={stayError} />
            {rooms.length === 0 ? (
                <EmptyState
                    icon={BedDouble}
                    title="Nenhum quarto disponível"
                    description={
                        hasDates
                            ? "Tente outras datas para esta unidade."
                            : "Esta unidade ainda não tem quartos para reserva."
                    }
                />
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {rooms.map((room) => (
                        <li
                            key={room.id}
                            className="rounded-card border-border bg-surface flex flex-col gap-2 border p-4 shadow-sm"
                        >
                            <h3 className="text-foreground text-base font-semibold">
                                <Link
                                    href={buildRoomHref(room.id, stayParams)}
                                    className="hover:underline"
                                >
                                    {`Quarto ${room.number} · ${room.roomType.name}`}
                                </Link>
                            </h3>
                            <p className="text-muted-foreground text-sm">
                                {`${formatGuests(room.roomType.maxGuests)} · Andar ${room.floor}`}
                            </p>
                            {room.isAccessible && (
                                <p className="text-muted-foreground flex items-center gap-1 text-sm">
                                    <Accessibility
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                    Acessível
                                </p>
                            )}
                            <p className="text-foreground text-base font-semibold">
                                {formatPrice(room.effectivePrice)}
                                <span className="text-muted-foreground text-sm font-normal">
                                    {" "}
                                    por noite
                                </span>
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
