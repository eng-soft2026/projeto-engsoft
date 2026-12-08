import { MEDIA_KINDS, MEDIA_SCOPES } from "../../constants/media.js";
import { apiFetch } from "../../lib/api-client.js";
import { resolveErrorMessage } from "../../lib/error-messages.js";
import {
    CloudinaryUploadError,
    uploadToCloudinary,
} from "../media/cloudinary-upload.js";
import { buildMediaAssetPath } from "../media/gallery-targets.js";

export function describeReviewUploadError(error) {
    if (error instanceof CloudinaryUploadError) {
        return "Não foi possível enviar o arquivo. Tente novamente.";
    }
    return resolveErrorMessage(error);
}

export function buildSignUploadBody(reviewId, { file, kind, durationSeconds }) {
    const body = {
        scope: MEDIA_SCOPES.REVIEW,
        targetId: reviewId,
        fileName: file.name,
        mimeType: file.type,
        bytes: file.size,
    };
    if (kind === MEDIA_KINDS.VIDEO) {
        body.durationSeconds = durationSeconds;
    }
    return body;
}

export function createReviewMediaUploader({
    fetchApi = apiFetch,
    upload = uploadToCloudinary,
} = {}) {
    async function uploadAsset(reviewId, item) {
        const signed = await fetchApi("/api/media/sign-upload", {
            method: "POST",
            body: buildSignUploadBody(reviewId, item),
        });
        await upload(signed, item.file);
        return signed.assetId;
    }

    async function discardAsset(reviewId, assetId) {
        try {
            await fetchApi(
                buildMediaAssetPath(MEDIA_SCOPES.REVIEW, reviewId, assetId),
                { method: "DELETE" },
            );
        } catch {
            return;
        }
    }

    async function attachToReview(reviewId, items) {
        const failures = [];
        for (const item of items) {
            let assetId = null;
            try {
                assetId = await uploadAsset(reviewId, item);
                await fetchApi(`/api/reviews/${reviewId}/media`, {
                    method: "POST",
                    body: { assetId },
                });
            } catch (error) {
                if (assetId) {
                    await discardAsset(reviewId, assetId);
                }
                failures.push({
                    fileName: item.file.name,
                    message: describeReviewUploadError(error),
                });
            }
        }
        return failures;
    }

    async function postComment(reviewId, content, items) {
        const assetIds = [];
        try {
            for (const item of items) {
                assetIds.push(await uploadAsset(reviewId, item));
            }
            return await fetchApi(`/api/reviews/${reviewId}/comments`, {
                method: "POST",
                body: { content, assetIds },
            });
        } catch (error) {
            for (const assetId of assetIds) {
                await discardAsset(reviewId, assetId);
            }
            throw error;
        }
    }

    return Object.freeze({ attachToReview, postComment });
}

export const reviewMediaUploader = createReviewMediaUploader();
