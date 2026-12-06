import Image from "next/image";
import Link from "next/link";
import { Check, ImageOff, MapPin, Star, X } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import {
    formatLocation,
    formatRating,
} from "../../search/components/search-result-card.jsx";
import { presentAcceptance, presentPolicy } from "../public-hotel-presenter.js";

export function PublicHotelHeader({ hotel }) {
    return (
        <header className="flex flex-col gap-2">
            <h1 className="text-foreground text-3xl font-semibold">
                {hotel.name}
            </h1>
            <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-sm">
                <Badge>{hotel.category}</Badge>
                <span className="flex items-center gap-1">
                    <Star aria-hidden="true" className="size-4" />
                    {formatRating(hotel.rating)}
                </span>
            </div>
        </header>
    );
}

export function PublicHotelDescription({ description }) {
    return (
        <Card aria-labelledby="hotel-description-title">
            <CardTitle>
                <span id="hotel-description-title">Sobre o hotel</span>
            </CardTitle>
            <p className="text-foreground mt-3 text-sm whitespace-pre-line">
                {description}
            </p>
        </Card>
    );
}

export function PublicHotelAmenities({ amenities }) {
    return (
        <Card aria-labelledby="hotel-amenities-title">
            <CardTitle>
                <span id="hotel-amenities-title">Comodidades</span>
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

function AcceptanceIcon({ isAllowed }) {
    const Icon = isAllowed ? Check : X;
    return (
        <Icon
            aria-hidden="true"
            className={isAllowed ? "text-success size-4" : "text-danger size-4"}
        />
    );
}

export function PublicHotelAcceptances({ acceptances }) {
    const items = acceptances.map(presentAcceptance);
    return (
        <Card aria-labelledby="hotel-acceptances-title">
            <CardTitle>
                <span id="hotel-acceptances-title">Regras da casa</span>
            </CardTitle>
            {items.length === 0 ? (
                <p className="text-muted-foreground mt-3 text-sm">
                    Nenhuma regra informada.
                </p>
            ) : (
                <ul className="mt-3 flex flex-col gap-3">
                    {items.map((item) => (
                        <li key={item.id} className="flex flex-col gap-1">
                            <span className="text-foreground flex items-center gap-2 text-sm font-medium">
                                <AcceptanceIcon isAllowed={item.isAllowed} />
                                {item.label}: {item.status}
                            </span>
                            {item.details && (
                                <span className="text-muted-foreground pl-6 text-sm">
                                    {item.details}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

export function PublicHotelPolicies({ policies }) {
    const items = policies.map(presentPolicy);
    return (
        <Card aria-labelledby="hotel-policies-title">
            <CardTitle>
                <span id="hotel-policies-title">Políticas</span>
            </CardTitle>
            {items.length === 0 ? (
                <p className="text-muted-foreground mt-3 text-sm">
                    Nenhuma política informada.
                </p>
            ) : (
                <dl className="mt-3 flex flex-col gap-4">
                    {items.map((item) => (
                        <div key={item.id} className="flex flex-col gap-1">
                            <dt className="text-foreground text-sm font-medium">
                                {item.title}{" "}
                                <Badge className="ml-1">{item.typeLabel}</Badge>
                            </dt>
                            <dd className="text-muted-foreground text-sm whitespace-pre-line">
                                {item.description}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </Card>
    );
}

function UnitCover({ coverImage, unitName }) {
    if (!coverImage) {
        return (
            <div
                role="img"
                aria-label="Sem foto"
                className="bg-muted text-muted-foreground flex aspect-[4/3] w-full items-center justify-center"
            >
                <ImageOff aria-hidden="true" className="size-8" />
            </div>
        );
    }
    return (
        <Image
            src={coverImage.url}
            alt={`Foto de capa de ${unitName}`}
            width={coverImage.width}
            height={coverImage.height}
            unoptimized
            className="aspect-[4/3] h-auto w-full object-cover"
        />
    );
}

export function PublicHotelUnits({ units }) {
    return (
        <section
            aria-labelledby="hotel-units-title"
            className="flex flex-col gap-4"
        >
            <h2
                id="hotel-units-title"
                className="text-foreground text-xl font-semibold"
            >
                Unidades
            </h2>
            {units.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                    Nenhuma unidade disponível.
                </p>
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {units.map((unit) => (
                        <li
                            key={unit.id}
                            className="rounded-card border-border bg-surface overflow-hidden border shadow-sm"
                        >
                            <UnitCover
                                coverImage={unit.coverImage}
                                unitName={unit.name}
                            />
                            <div className="flex flex-col gap-2 p-4">
                                <h3 className="text-foreground text-base font-semibold">
                                    <Link
                                        href={`/units/${unit.id}`}
                                        className="hover:underline"
                                    >
                                        {unit.name}
                                    </Link>
                                </h3>
                                {unit.address && (
                                    <p className="text-muted-foreground flex items-center gap-1 text-sm">
                                        <MapPin
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                        {formatLocation(unit.address)}
                                    </p>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
