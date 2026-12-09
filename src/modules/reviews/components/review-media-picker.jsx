"use client";

import { useId, useRef, useState } from "react";
import { Film, ImagePlus, Image as ImageIcon, X } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { MAX_REVIEW_MEDIA, MEDIA_KINDS } from "../../../constants/media.js";
import {
    ACCEPTED_REVIEW_MEDIA_TYPES,
    formatReviewMediaLimitMessage,
    selectReviewMediaFiles,
} from "../review-media-files.js";

function formatMediaCount(count) {
    return `${count} de ${MAX_REVIEW_MEDIA} mídias`;
}

export function ReviewMediaPicker({
    items,
    onChange,
    limits,
    isDisabled = false,
    readDuration,
}) {
    const inputRef = useRef(null);
    const keyCounterRef = useRef(0);
    const hintId = useId();
    const [errors, setErrors] = useState([]);
    const [isReading, setIsReading] = useState(false);
    const isFull = items.length >= MAX_REVIEW_MEDIA;

    async function handleFilesSelected(event) {
        const files = Array.from(event.target.files);
        event.target.value = "";
        if (files.length === 0) {
            return;
        }
        setIsReading(true);
        try {
            const { accepted, rejected, hasReachedLimit } =
                await selectReviewMediaFiles(files, {
                    limits,
                    usedCount: items.length,
                    ...(readDuration ? { readDuration } : {}),
                });
            const nextErrors = rejected.map(
                ({ file, error }) => `${file.name}: ${error}`,
            );
            if (hasReachedLimit) {
                nextErrors.push(formatReviewMediaLimitMessage());
            }
            setErrors(nextErrors);
            const keyed = accepted.map((item) => {
                keyCounterRef.current += 1;
                return { ...item, key: `media-${keyCounterRef.current}` };
            });
            onChange([...items, ...keyed]);
        } finally {
            setIsReading(false);
        }
    }

    function removeItem(key) {
        onChange(items.filter((item) => item.key !== key));
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
                <input
                    ref={inputRef}
                    type="file"
                    multiple
                    accept={ACCEPTED_REVIEW_MEDIA_TYPES}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={handleFilesSelected}
                />
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={isDisabled || isFull}
                    isLoading={isReading}
                    aria-describedby={hintId}
                    onClick={() => inputRef.current?.click()}
                >
                    <ImagePlus aria-hidden="true" className="size-4" />
                    Adicionar fotos ou vídeos
                </Button>
                <span className="text-muted-foreground text-sm">
                    {formatMediaCount(items.length)}
                </span>
            </div>
            <p id={hintId} className="text-muted-foreground text-xs">
                Até {MAX_REVIEW_MEDIA} arquivos: fotos JPG ou vídeos MP4, WebM
                ou MOV de até {limits.maxReviewVideoSeconds} segundos.
            </p>
            {errors.length > 0 && (
                <ul role="alert" className="text-danger flex flex-col text-xs">
                    {errors.map((error) => (
                        <li key={error}>{error}</li>
                    ))}
                </ul>
            )}
            {items.length > 0 && (
                <ul className="flex flex-col gap-1">
                    {items.map((item) => (
                        <li
                            key={item.key}
                            className="rounded-control border-border flex items-center justify-between gap-2 border px-3 py-1 text-sm"
                        >
                            <span className="text-foreground flex min-w-0 items-center gap-2">
                                {item.kind === MEDIA_KINDS.VIDEO ? (
                                    <Film
                                        aria-hidden="true"
                                        className="size-4 shrink-0"
                                    />
                                ) : (
                                    <ImageIcon
                                        aria-hidden="true"
                                        className="size-4 shrink-0"
                                    />
                                )}
                                <span className="truncate">
                                    {item.file.name}
                                </span>
                            </span>
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={isDisabled}
                                aria-label={`Remover ${item.file.name}`}
                                onClick={() => removeItem(item.key)}
                            >
                                <X aria-hidden="true" className="size-4" />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
