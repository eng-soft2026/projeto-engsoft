"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { joinClassNames } from "../../../utils/class-names.js";

const PREVIOUS_KEYS = new Set(["ArrowLeft"]);
const NEXT_KEYS = new Set(["ArrowRight"]);

export function formatPhotoPosition(index, total) {
    return `Foto ${index + 1} de ${total}`;
}

function wrapIndex(index, total) {
    return (index + total) % total;
}

function EmptyGallery({ label }) {
    return (
        <div
            role="img"
            aria-label={label}
            className="rounded-card bg-muted text-muted-foreground flex aspect-[16/9] w-full items-center justify-center"
        >
            <ImageOff aria-hidden="true" className="size-10" />
        </div>
    );
}

export function PublicHotelGallery({
    hotelName,
    images,
    emptyLabel = "Hotel sem fotos",
}) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const total = images.length;

    if (total === 0) {
        return <EmptyGallery label={emptyLabel} />;
    }

    const current = images[currentIndex];
    const hasNavigation = total > 1;

    function showPhoto(index) {
        setCurrentIndex(wrapIndex(index, total));
    }

    function handleKeyDown(event) {
        if (!hasNavigation) {
            return;
        }
        if (PREVIOUS_KEYS.has(event.key)) {
            event.preventDefault();
            showPhoto(currentIndex - 1);
        }
        if (NEXT_KEYS.has(event.key)) {
            event.preventDefault();
            showPhoto(currentIndex + 1);
        }
    }

    return (
        <section
            aria-roledescription="galeria"
            aria-label={`Fotos de ${hotelName}`}
            className="flex flex-col gap-3"
            onKeyDown={handleKeyDown}
        >
            <div className="rounded-card bg-muted relative overflow-hidden">
                <Image
                    src={current.url}
                    alt={`${hotelName}, ${formatPhotoPosition(currentIndex, total).toLowerCase()}`}
                    width={current.width}
                    height={current.height}
                    unoptimized
                    priority
                    className="aspect-[16/9] h-auto w-full object-cover"
                />
                {hasNavigation && (
                    <div className="absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-between">
                        <Button
                            variant="secondary"
                            size="sm"
                            aria-label="Foto anterior"
                            onClick={() => showPhoto(currentIndex - 1)}
                        >
                            <ChevronLeft
                                aria-hidden="true"
                                className="size-4"
                            />
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            aria-label="Próxima foto"
                            onClick={() => showPhoto(currentIndex + 1)}
                        >
                            <ChevronRight
                                aria-hidden="true"
                                className="size-4"
                            />
                        </Button>
                    </div>
                )}
            </div>
            <p aria-live="polite" className="text-muted-foreground text-sm">
                {formatPhotoPosition(currentIndex, total)}
            </p>
            {hasNavigation && (
                <ul
                    aria-label="Miniaturas"
                    className="flex gap-2 overflow-x-auto"
                >
                    {images.map((image, index) => {
                        const isCurrent = index === currentIndex;
                        return (
                            <li key={image.id} className="shrink-0">
                                <button
                                    type="button"
                                    aria-label={`Ver ${formatPhotoPosition(index, total).toLowerCase()}`}
                                    aria-current={
                                        isCurrent ? "true" : undefined
                                    }
                                    onClick={() => showPhoto(index)}
                                    className={joinClassNames(
                                        "focus-visible:ring-ring overflow-hidden rounded-md border-2 focus-visible:ring-2 focus-visible:outline-none",
                                        isCurrent
                                            ? "border-primary"
                                            : "border-transparent",
                                    )}
                                >
                                    <Image
                                        src={image.url}
                                        alt=""
                                        width={96}
                                        height={64}
                                        unoptimized
                                        className="h-16 w-24 object-cover"
                                    />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
