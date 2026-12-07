import { describe, expect, it, vi } from "vitest";
import {
    ACCEPTED_REVIEW_MEDIA_TYPES,
    INVALID_REVIEW_MEDIA_MESSAGE,
    UNREADABLE_VIDEO_MESSAGE,
    formatReviewMediaLimitMessage,
    formatVideoTooLongMessage,
    resolveReviewMediaKind,
    selectReviewMediaFiles,
    validateReviewMediaFile,
} from "../../../src/modules/reviews/review-media-files.js";

const MEGABYTE = 1024 * 1024;
const LIMITS = Object.freeze({
    maxImageBytes: 10 * MEGABYTE,
    maxVideoBytes: 50 * MEGABYTE,
    maxReviewVideoSeconds: 10,
});

function buildFile(name, type, size = 1024) {
    return { name, type, size };
}

const PHOTO = buildFile("quarto.jpg", "image/jpeg");
const VIDEO = buildFile("piscina.mp4", "video/mp4");

describe("ACCEPTED_REVIEW_MEDIA_TYPES", () => {
    it("accepts JPG photos and MP4, WebM and MOV videos", () => {
        expect(ACCEPTED_REVIEW_MEDIA_TYPES.split(",")).toEqual(
            expect.arrayContaining([
                "image/jpeg",
                ".jpg",
                ".jpeg",
                "video/mp4",
                ".mp4",
                "video/webm",
                ".webm",
                "video/quicktime",
                ".mov",
            ]),
        );
    });
});

describe("resolveReviewMediaKind", () => {
    it.each([
        [PHOTO, "IMAGE"],
        [buildFile("a.JPEG", "image/jpeg"), "IMAGE"],
        [VIDEO, "VIDEO"],
        [buildFile("a.mov", "video/quicktime"), "VIDEO"],
        [buildFile("a.png", "image/png"), null],
        [buildFile("a.mp4", "image/jpeg"), null],
        [buildFile("a", "video/webm"), null],
    ])("reads the kind of %o", (file, expected) => {
        expect(resolveReviewMediaKind(file)).toBe(expected);
    });
});

describe("validateReviewMediaFile", () => {
    it("accepts a photo and a video within the limits", () => {
        expect(validateReviewMediaFile(PHOTO, null, LIMITS)).toBeNull();
        expect(validateReviewMediaFile(VIDEO, 10, LIMITS)).toBeNull();
    });

    it("refuses an unsupported format", () => {
        expect(
            validateReviewMediaFile(
                buildFile("a.gif", "image/gif"),
                null,
                LIMITS,
            ),
        ).toBe(INVALID_REVIEW_MEDIA_MESSAGE);
    });

    it("refuses a video longer than 10 seconds", () => {
        expect(validateReviewMediaFile(VIDEO, 10.5, LIMITS)).toBe(
            formatVideoTooLongMessage(10),
        );
        expect(formatVideoTooLongMessage(10)).toBe(
            "O vídeo deve ter no máximo 10 segundos.",
        );
    });

    it("refuses a video whose duration cannot be read", () => {
        expect(validateReviewMediaFile(VIDEO, null, LIMITS)).toBe(
            UNREADABLE_VIDEO_MESSAGE,
        );
        expect(validateReviewMediaFile(VIDEO, Number.NaN, LIMITS)).toBe(
            UNREADABLE_VIDEO_MESSAGE,
        );
    });

    it("refuses files above the size limit of their kind", () => {
        expect(
            validateReviewMediaFile(
                buildFile("a.jpg", "image/jpeg", 11 * MEGABYTE),
                null,
                LIMITS,
            ),
        ).toBe("A foto deve ter no máximo 10 MB.");
        expect(
            validateReviewMediaFile(
                buildFile("a.mp4", "video/mp4", 51 * MEGABYTE),
                5,
                LIMITS,
            ),
        ).toBe("O vídeo deve ter no máximo 50 MB.");
    });
});

describe("selectReviewMediaFiles", () => {
    it("reads the duration of videos only", async () => {
        const readDuration = vi.fn().mockResolvedValue(4.2);

        const { accepted } = await selectReviewMediaFiles([PHOTO, VIDEO], {
            limits: LIMITS,
            usedCount: 0,
            readDuration,
        });

        expect(readDuration).toHaveBeenCalledExactlyOnceWith(VIDEO);
        expect(accepted).toEqual([
            { file: PHOTO, kind: "IMAGE", durationSeconds: null },
            { file: VIDEO, kind: "VIDEO", durationSeconds: 4.2 },
        ]);
    });

    it("refuses the 5th media of the review", async () => {
        const files = Array.from({ length: 5 }, (_, index) =>
            buildFile(`foto-${index}.jpg`, "image/jpeg"),
        );

        const result = await selectReviewMediaFiles(files, {
            limits: LIMITS,
            usedCount: 0,
        });

        expect(result.accepted).toHaveLength(4);
        expect(result.hasReachedLimit).toBe(true);
        expect(formatReviewMediaLimitMessage()).toBe(
            "Envie no máximo 4 mídias.",
        );
    });

    it("counts the media already chosen", async () => {
        const result = await selectReviewMediaFiles([PHOTO, PHOTO], {
            limits: LIMITS,
            usedCount: 3,
        });

        expect(result.accepted).toHaveLength(1);
        expect(result.hasReachedLimit).toBe(true);
    });

    it("rejects a video longer than 10 seconds with its reason", async () => {
        const result = await selectReviewMediaFiles([VIDEO], {
            limits: LIMITS,
            usedCount: 0,
            readDuration: vi.fn().mockResolvedValue(12),
        });

        expect(result.accepted).toEqual([]);
        expect(result.rejected).toEqual([
            { file: VIDEO, error: "O vídeo deve ter no máximo 10 segundos." },
        ]);
    });
});
