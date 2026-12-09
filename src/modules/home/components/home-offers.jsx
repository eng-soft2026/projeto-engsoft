import Image from "next/image";
import Link from "next/link";
import { ImageOff, Tag } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { DISCOUNT_TYPES } from "../../../constants/promotion.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

export function formatDiscount({ discountType, discountValue }) {
    if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
        return `${Number(discountValue).toLocaleString("pt-BR")}% de desconto`;
    }
    return `${formatPrice(discountValue)} de desconto por diária`;
}

export function formatOfferConditions({ stayFrom, stayUntil, minimumNights }) {
    const period = `Estadias de ${formatCalendarDate(stayFrom)} a ${formatCalendarDate(stayUntil)}`;
    if (minimumNights <= 1) {
        return period;
    }
    return `${period}, mínimo de ${minimumNights} noites`;
}

function OfferCover({ hotel }) {
    if (!hotel.coverImage) {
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
            src={hotel.coverImage.url}
            alt={`Foto de capa de ${hotel.name}`}
            width={hotel.coverImage.width}
            height={hotel.coverImage.height}
            unoptimized
            className="aspect-[4/3] h-auto w-full object-cover"
        />
    );
}

export function HomeOffers({ offers }) {
    if (offers.length === 0) {
        return (
            <EmptyState
                icon={Tag}
                title="Nenhuma oferta no momento"
                description="As promoções dos hotéis aparecem aqui."
            />
        );
    }

    return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {offers.map((offer) => (
                <li key={offer.id}>
                    <Link
                        href={`/hotels/${encodeURIComponent(offer.hotel.id)}`}
                        className="rounded-card border-border bg-surface hover:bg-muted focus-visible:ring-ring flex h-full flex-col overflow-hidden border shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <OfferCover hotel={offer.hotel} />
                        <div className="flex flex-1 flex-col gap-1 p-4">
                            <Badge tone="success" className="self-start">
                                {formatDiscount(offer)}
                            </Badge>
                            <span className="text-foreground font-semibold">
                                {offer.hotel.name}
                            </span>
                            <span className="text-muted-foreground text-sm">
                                {offer.name}
                            </span>
                            <span className="text-muted-foreground text-sm">
                                {formatOfferConditions(offer)}
                            </span>
                            <span className="text-muted-foreground text-sm">
                                {`Válida até ${formatCalendarDate(offer.validUntil)}`}
                            </span>
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
