import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api-client.js";
import { CloudinaryUploadError } from "../../../src/modules/media/cloudinary-upload.js";
import {
    buildSignUploadBody,
    createReviewMediaUploader,
    describeReviewUploadError,
} from "../../../src/modules/reviews/review-media-upload.js";

const REVIEW_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const SIGN_PATH = "/api/media/sign-upload";

const PHOTO = Object.freeze({
    file: { name: "quarto.jpg", type: "image/jpeg", size: 2048 },
    kind: "IMAGE",
    durationSeconds: null,
});
const VIDEO = Object.freeze({
    file: { name: "piscina.mp4", type: "video/mp4", size: 4096 },
    kind: "VIDEO",
    durationSeconds: 8.5,
});

function createWorld({ failOn = () => null } = {}) {
    let assetCounter = 0;
    const fetchApi = vi.fn(async (path, init) => {
        const error = failOn(path, init);
        if (error) {
            throw error;
        }
        if (path === SIGN_PATH) {
            assetCounter += 1;
            return { assetId: `asset-${assetCounter}` };
        }
        return { ok: true };
    });
    const upload = vi.fn().mockResolvedValue({});
    const uploader = createReviewMediaUploader({ fetchApi, upload });
    return { uploader, fetchApi, upload };
}

function listPaths(fetchApi) {
    return fetchApi.mock.calls.map(([path, init]) => `${init.method} ${path}`);
}

describe("buildSignUploadBody", () => {
    it("signs a photo without duration and a video with it", () => {
        expect(buildSignUploadBody(REVIEW_ID, PHOTO)).toEqual({
            scope: "REVIEW",
            targetId: REVIEW_ID,
            fileName: "quarto.jpg",
            mimeType: "image/jpeg",
            bytes: 2048,
        });
        expect(buildSignUploadBody(REVIEW_ID, VIDEO)).toMatchObject({
            mimeType: "video/mp4",
            durationSeconds: 8.5,
        });
    });
});

describe("describeReviewUploadError", () => {
    it("explains a Cloudinary failure and an API error", () => {
        expect(describeReviewUploadError(new CloudinaryUploadError())).toBe(
            "Não foi possível enviar o arquivo. Tente novamente.",
        );
        expect(
            describeReviewUploadError(
                new ApiError({
                    code: "VIDEO_TOO_LONG",
                    message: "Vídeo longo.",
                    status: 400,
                }),
            ),
        ).toEqual(expect.any(String));
    });
});

describe("attachToReview", () => {
    it("signs, uploads and registers each file in order", async () => {
        const { uploader, fetchApi, upload } = createWorld();

        const failures = await uploader.attachToReview(REVIEW_ID, [
            PHOTO,
            VIDEO,
        ]);

        expect(failures).toEqual([]);
        expect(upload).toHaveBeenCalledTimes(2);
        expect(listPaths(fetchApi)).toEqual([
            `POST ${SIGN_PATH}`,
            `POST /api/reviews/${REVIEW_ID}/media`,
            `POST ${SIGN_PATH}`,
            `POST /api/reviews/${REVIEW_ID}/media`,
        ]);
        expect(fetchApi.mock.calls[3][1].body).toEqual({ assetId: "asset-2" });
    });

    it("keeps going after a failure and discards the uploaded asset", async () => {
        const refused = new ApiError({
            code: "VIDEO_TOO_LONG",
            message: "O vídeo deve ter no máximo 10 segundos.",
            status: 400,
        });
        let mediaCalls = 0;
        const { uploader, fetchApi } = createWorld({
            failOn: (path) => {
                if (!path.endsWith("/media")) {
                    return null;
                }
                mediaCalls += 1;
                return mediaCalls === 1 ? refused : null;
            },
        });

        const failures = await uploader.attachToReview(REVIEW_ID, [
            VIDEO,
            PHOTO,
        ]);

        expect(failures).toEqual([
            { fileName: "piscina.mp4", message: expect.any(String) },
        ]);
        expect(listPaths(fetchApi)).toContain(
            `DELETE /api/media/asset-1?scope=REVIEW&targetId=${REVIEW_ID}`,
        );
        expect(mediaCalls).toBe(2);
    });

    it("does not discard when the upload itself failed", async () => {
        const { uploader, fetchApi, upload } = createWorld();
        upload.mockRejectedValueOnce(new CloudinaryUploadError(500));

        const failures = await uploader.attachToReview(REVIEW_ID, [PHOTO]);

        expect(failures).toHaveLength(1);
        expect(
            listPaths(fetchApi).some((path) => path.startsWith("DELETE")),
        ).toBe(false);
    });
});

describe("postComment", () => {
    it("uploads every file and posts the comment with their asset ids", async () => {
        const { uploader, fetchApi } = createWorld();

        await uploader.postComment(REVIEW_ID, "Voltei!", [PHOTO, VIDEO]);

        const [path, init] = fetchApi.mock.calls.at(-1);
        expect(path).toBe(`/api/reviews/${REVIEW_ID}/comments`);
        expect(init.body).toEqual({
            content: "Voltei!",
            assetIds: ["asset-1", "asset-2"],
        });
    });

    it("discards the uploaded assets when the comment is refused", async () => {
        const refused = new ApiError({
            code: "MEDIA_IN_USE",
            message: "Mídia em uso.",
            status: 409,
        });
        const { uploader, fetchApi } = createWorld({
            failOn: (path) => (path.endsWith("/comments") ? refused : null),
        });

        await expect(
            uploader.postComment(REVIEW_ID, "Voltei!", [PHOTO, VIDEO]),
        ).rejects.toBe(refused);
        expect(
            listPaths(fetchApi).filter((path) => path.startsWith("DELETE")),
        ).toHaveLength(2);
    });

    it("ignores a failed discard", async () => {
        const { uploader } = createWorld({
            failOn: (path, init) =>
                path.endsWith("/comments") || init.method === "DELETE"
                    ? new Error("falhou")
                    : null,
        });

        await expect(
            uploader.postComment(REVIEW_ID, "Voltei!", [PHOTO]),
        ).rejects.toThrow("falhou");
    });
});
