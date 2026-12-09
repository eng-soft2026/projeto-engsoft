import Image from "next/image";
import Link from "next/link";
import { BedDouble, ImageOff, MapPin, Star } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";

export function formatLocation({ neighborhood, city, state }) {
    const place = [neighborhood, city].filter(Boolean).join(", ");
    return state ? `${place} - ${state}` : place;
}

export function formatRating({ average, count }) {
    if (average === null || count === 0) {
        return "Sem avaliações";
    }
    const label = count === 1 ? "avaliação" : "avaliações";
    return `${String(average).replace(".", ",")} (${count} ${label})`;
}

export function formatNights(nights) {
    return nights === 1 ? "1 noite" : `${nights} noites`;
}

export function formatAvailableRooms(count) {
    return count === 1 ? "1 quarto disponível" : `${count} quartos disponíveis`;
}

function CoverImage({ coverImage, hotelName }) {
    if (!coverImage) {
        return (
            <div
                aria-label="Sem foto"
                role="img"
                className="bg-muted text-muted-foreground flex aspect-[4/3] w-full items-center justify-center"
            >
                <ImageOff aria-hidden="true" className="size-8" />
            </div>
        );
    }

    return (
        <Image
            src={coverImage.url}
            alt={`Foto de capa de ${hotelName}`}
            width={coverImage.width}
            height={coverImage.height}
            unoptimized
            className="aspect-[4/3] h-auto w-full object-cover"
        />
    );
}

function PriceSummary({ price }) {
    if (!price) {
        return (
            <p className="text-muted-foreground text-sm">
                Informe as datas para ver o preço.
            </p>
        );
    }

    return (
        <div className="flex flex-col items-end gap-0.5 text-right">
            {price.originalPerNight && (
                <p className="text-muted-foreground text-sm">
                    <span className="sr-only">Preço sem promoção: </span>
                    <s>{formatPrice(price.originalPerNight)}</s>
                </p>
            )}
            <p className="text-foreground text-lg font-semibold">
                {formatPrice(price.perNight)}
                <span className="text-muted-foreground text-sm font-normal">
                    {" "}
                    por noite
                </span>
            </p>
            <p className="text-muted-foreground text-sm">
                {`${formatPrice(price.total)} no total (${formatNights(price.nights)})`}
            </p>
        </div>
    );
}

export function SearchResultCard({ result, href, onSelect }) {
    return (
        <Link
            href={href}
            onClick={onSelect}
            className="rounded-card border-border bg-surface hover:bg-muted focus-visible:ring-ring flex h-full flex-col overflow-hidden border shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
            <CoverImage
                coverImage={result.coverImage}
                hotelName={result.hotel.name}
            />
            <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                        <h2 className="text-foreground font-semibold">
                            {result.hotel.name}
                        </h2>
                        <Badge>{result.hotel.category}</Badge>
                    </div>
                    <p className="text-muted-foreground text-sm">
                        {result.unitName}
                    </p>
                    <p className="text-muted-foreground flex items-center gap-1 text-sm">
                        <MapPin aria-hidden="true" className="size-4" />
                        {formatLocation(result.location)}
                    </p>
                </div>
                <div className="mt-auto flex items-end justify-between gap-3">
                    <div className="flex flex-col gap-1 text-sm">
                        <p className="text-foreground flex items-center gap-1">
                            <Star aria-hidden="true" className="size-4" />
                            {formatRating(result.rating)}
                        </p>
                        <p className="text-muted-foreground flex items-center gap-1">
                            <BedDouble aria-hidden="true" className="size-4" />
                            {formatAvailableRooms(result.availableRoomCount)}
                        </p>
                    </div>
                    <PriceSummary price={result.price} />
                </div>
            </div>
        </Link>
    );
}
