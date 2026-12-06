"use client";

import "leaflet/dist/leaflet.css";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { divIcon } from "leaflet";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { ImageOff, MapPinOff, Star, X } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    OSM_ATTRIBUTION,
    OSM_TILE_URL,
} from "../../units/components/unit-location-map.jsx";
import {
    buildMapBounds,
    buildMapPoints,
    formatMissingLocationCount,
} from "../search-map-points.js";
import { formatRating } from "./search-result-card.jsx";

const MARKER_SIZE = 24;
const MAX_FIT_ZOOM = 15;
const FIT_PADDING = [32, 32];

function createMarkerIcon() {
    return divIcon({
        className: "",
        html: '<span class="bg-primary border-surface block size-6 rounded-full border-4 shadow-md"></span>',
        iconSize: [MARKER_SIZE, MARKER_SIZE],
        iconAnchor: [MARKER_SIZE / 2, MARKER_SIZE / 2],
    });
}

function MiniCardPhoto({ coverImage, hotelName }) {
    if (!coverImage) {
        return (
            <div
                aria-label="Sem foto"
                role="img"
                className="bg-muted text-muted-foreground flex size-24 shrink-0 items-center justify-center"
            >
                <ImageOff aria-hidden="true" className="size-6" />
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
            className="size-24 shrink-0 object-cover"
        />
    );
}

function formatMiniCardPrice(price) {
    if (!price) {
        return "Informe as datas para ver o preço.";
    }
    return `${formatPrice(price.perNight)} por noite`;
}

export function SearchMapMiniCard({ result, onSelect, onClose }) {
    return (
        <article
            aria-label={`Hospedagem selecionada: ${result.hotel.name}`}
            className="rounded-card border-border bg-surface flex overflow-hidden border shadow-md"
        >
            <MiniCardPhoto
                coverImage={result.coverImage}
                hotelName={result.hotel.name}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                    <h2 className="text-foreground font-semibold">
                        {result.hotel.name}
                    </h2>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-control focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <X aria-hidden="true" className="size-4" />
                    </button>
                </div>
                <p className="text-muted-foreground">{result.unitName}</p>
                <p className="text-foreground flex items-center gap-1">
                    <Star aria-hidden="true" className="size-4" />
                    {formatRating(result.rating)}
                </p>
                <p className="text-foreground font-medium">
                    {formatMiniCardPrice(result.price)}
                </p>
                <Link
                    href={result.href}
                    onClick={onSelect}
                    className="text-primary focus-visible:ring-ring rounded-control w-fit font-medium underline focus-visible:ring-2 focus-visible:outline-none"
                >
                    Ver hospedagem
                </Link>
            </div>
        </article>
    );
}

function MapAttribution() {
    return (
        <p className="text-muted-foreground text-xs">
            Mapa ©{" "}
            <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline"
            >
                OpenStreetMap
            </a>{" "}
            contributors
        </p>
    );
}

export function SearchResultsMap({ results, onSelectResult }) {
    const markerIcon = useMemo(createMarkerIcon, []);
    const points = useMemo(() => buildMapPoints(results), [results]);
    const bounds = useMemo(() => buildMapBounds(points), [points]);
    const [selectedUnitId, setSelectedUnitId] = useState(null);
    const selected = points.find(
        ({ result }) => result.unitId === selectedUnitId,
    )?.result;
    const missingCount = results.length - points.length;

    if (points.length === 0) {
        return (
            <EmptyState
                icon={MapPinOff}
                title="Nenhuma hospedagem com localização"
                description="As hospedagens desta página aparecem só na lista."
            />
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="relative">
                <MapContainer
                    bounds={bounds}
                    boundsOptions={{
                        maxZoom: MAX_FIT_ZOOM,
                        padding: FIT_PADDING,
                    }}
                    scrollWheelZoom={false}
                    className="rounded-card border-border isolate h-[32rem] w-full border"
                >
                    <TileLayer
                        url={OSM_TILE_URL}
                        attribution={OSM_ATTRIBUTION}
                    />
                    {points.map(({ result, position }) => (
                        <Marker
                            key={result.unitId}
                            position={position}
                            icon={markerIcon}
                            title={`${result.hotel.name} - ${result.unitName}`}
                            alt={`${result.hotel.name} - ${result.unitName}`}
                            eventHandlers={{
                                click: () => setSelectedUnitId(result.unitId),
                            }}
                        />
                    ))}
                </MapContainer>
                {selected && (
                    <div className="absolute inset-x-3 bottom-3 z-10 sm:right-auto sm:w-96">
                        <SearchMapMiniCard
                            result={selected}
                            onSelect={() => onSelectResult(selected.unitId)}
                            onClose={() => setSelectedUnitId(null)}
                        />
                    </div>
                )}
            </div>
            {missingCount > 0 && (
                <p className="text-muted-foreground text-sm">
                    {formatMissingLocationCount(missingCount)}
                </p>
            )}
            <MapAttribution />
        </div>
    );
}
