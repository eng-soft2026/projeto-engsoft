import Image from "next/image";
import { MEDIA_KINDS } from "../../../constants/media.js";

const FALLBACK_SIZE = 160;

export function formatReviewMediaLabel(kind, index, ownerLabel) {
    const noun = kind === MEDIA_KINDS.VIDEO ? "Vídeo" : "Foto";
    return `${noun} ${index + 1} ${ownerLabel}`;
}

export function ReviewMediaList({ media, ownerLabel }) {
    if (media.length === 0) {
        return null;
    }

    return (
        <ul className="flex flex-wrap gap-2">
            {media.map((item, index) => {
                const label = formatReviewMediaLabel(
                    item.type,
                    index,
                    ownerLabel,
                );
                return (
                    <li
                        key={item.id}
                        className="rounded-control border-border bg-muted overflow-hidden border"
                    >
                        {item.type === MEDIA_KINDS.VIDEO ? (
                            <video
                                src={item.url}
                                controls
                                preload="metadata"
                                aria-label={label}
                                className="h-40 w-56 object-cover"
                            />
                        ) : (
                            <Image
                                src={item.url}
                                alt={label}
                                width={item.width ?? FALLBACK_SIZE}
                                height={item.height ?? FALLBACK_SIZE}
                                unoptimized
                                className="h-40 w-auto object-cover"
                            />
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
