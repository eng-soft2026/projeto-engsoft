import {
    MAX_REVIEW_MEDIA,
    MEDIA_FORMATS_BY_MIME_TYPE,
    MEDIA_KINDS,
    MEDIA_SCOPE_KINDS,
    MEDIA_SCOPES,
} from "../../constants/media.js";
import { formatMegabytes } from "../media/client-upload.js";

const REVIEW_KINDS = MEDIA_SCOPE_KINDS[MEDIA_SCOPES.REVIEW];

const REVIEW_FORMATS = Object.entries(MEDIA_FORMATS_BY_MIME_TYPE).filter(
    ([, format]) => REVIEW_KINDS.includes(format.kind),
);

export const ACCEPTED_REVIEW_MEDIA_TYPES = REVIEW_FORMATS.flatMap(
    ([mimeType, format]) => [
        mimeType,
        ...format.extensions.map((extension) => `.${extension}`),
    ],
).join(",");

export const INVALID_REVIEW_MEDIA_MESSAGE =
    "Envie uma foto JPG ou JPEG ou um vídeo MP4, WebM ou MOV.";

export const UNREADABLE_VIDEO_MESSAGE =
    "Não foi possível ler a duração do vídeo.";

export function formatReviewMediaLimitMessage() {
    return `Envie no máximo ${MAX_REVIEW_MEDIA} mídias.`;
}

export function formatVideoTooLongMessage(maxSeconds) {
    return `O vídeo deve ter no máximo ${maxSeconds} segundos.`;
}

function readExtension(fileName) {
    const dotIndex = fileName.lastIndexOf(".");
    if (dotIndex < 0) {
        return "";
    }
    return fileName.slice(dotIndex + 1).toLowerCase();
}

export function resolveReviewMediaKind(file) {
    const format = MEDIA_FORMATS_BY_MIME_TYPE[file.type?.toLowerCase()];
    if (!format || !REVIEW_KINDS.includes(format.kind)) {
        return null;
    }
    if (!format.extensions.includes(readExtension(file.name ?? ""))) {
        return null;
    }
    return format.kind;
}

export function validateReviewMediaFile(file, durationSeconds, limits) {
    const kind = resolveReviewMediaKind(file);
    if (!kind) {
        return INVALID_REVIEW_MEDIA_MESSAGE;
    }
    const isVideo = kind === MEDIA_KINDS.VIDEO;
    const maxBytes = isVideo ? limits.maxVideoBytes : limits.maxImageBytes;
    if (file.size <= 0 || file.size > maxBytes) {
        const noun = isVideo ? "O vídeo" : "A foto";
        return `${noun} deve ter no máximo ${formatMegabytes(maxBytes)} MB.`;
    }
    if (!isVideo) {
        return null;
    }
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
        return UNREADABLE_VIDEO_MESSAGE;
    }
    if (durationSeconds > limits.maxReviewVideoSeconds) {
        return formatVideoTooLongMessage(limits.maxReviewVideoSeconds);
    }
    return null;
}

export function readVideoDuration(file) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement("video");
        function finish(duration) {
            URL.revokeObjectURL(url);
            resolve(duration);
        }
        video.preload = "metadata";
        video.addEventListener("loadedmetadata", () => finish(video.duration));
        video.addEventListener("error", () => finish(null));
        video.src = url;
    });
}

export async function selectReviewMediaFiles(
    files,
    { limits, usedCount, readDuration = readVideoDuration },
) {
    const accepted = [];
    const rejected = [];
    let remainingSlots = Math.max(MAX_REVIEW_MEDIA - usedCount, 0);
    let hasReachedLimit = false;

    for (const file of files) {
        const kind = resolveReviewMediaKind(file);
        const durationSeconds =
            kind === MEDIA_KINDS.VIDEO ? await readDuration(file) : null;
        const error = validateReviewMediaFile(file, durationSeconds, limits);
        if (error) {
            rejected.push({ file, error });
            continue;
        }
        if (remainingSlots === 0) {
            hasReachedLimit = true;
            continue;
        }
        accepted.push({ file, kind, durationSeconds });
        remainingSlots -= 1;
    }
    return { accepted, rejected, hasReachedLimit };
}
