import { getMediaLimits } from "../config/media.js";
import { MAX_REVIEW_MEDIA, MEDIA_SCOPES } from "../constants/media.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { logger as defaultLogger } from "../lib/logger.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { cloudinaryGateway as defaultCloudinaryGateway } from "../modules/media/cloudinary-gateway.js";
import { buildMediaPublicId } from "../modules/media/media-rules.js";
import {
    buildReviewMediaData,
    createReviewMediaVerifier,
    presentReviewMedia,
} from "../modules/media/review-media-verifier.js";
import { mediaReferenceRepository as defaultMediaReferenceRepository } from "../repositories/media-reference-repository.js";
import { reviewMediaRepository as defaultReviewMediaRepository } from "../repositories/review-media-repository.js";

export { presentReviewMedia };

function createReviewNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    );
}

function createMediaLimitError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_MEDIA_LIMIT_REACHED,
        `A avaliação pode ter no máximo ${MAX_REVIEW_MEDIA} mídias.`,
    );
}

export function createReviewMediaService({
    reviewMediaRepository = defaultReviewMediaRepository,
    mediaReferenceRepository = defaultMediaReferenceRepository,
    cloudinaryGateway = defaultCloudinaryGateway,
    transactionRunner = defaultTransactionRunner,
    getLimits = getMediaLimits,
    logger = defaultLogger,
} = {}) {
    const verifier = createReviewMediaVerifier({
        cloudinaryGateway,
        mediaReferenceRepository,
        reviewMediaRepository,
        getLimits,
        logger,
    });

    async function assertOwnReview(customer, reviewId) {
        const review = await reviewMediaRepository.findReviewAuthor(reviewId);
        if (!review || review.userId !== customer.id) {
            throw createReviewNotFoundError();
        }
    }

    function writeMedia(reviewId, publicId, verified) {
        return transactionRunner.run(async (client) => {
            await reviewMediaRepository.lockReview(reviewId, client);
            await verifier.assertAssetIsFree(publicId, client);
            const count = await reviewMediaRepository.countByReview(
                reviewId,
                client,
            );
            if (count >= MAX_REVIEW_MEDIA) {
                throw createMediaLimitError();
            }
            return verifier.insertMedia(
                { reviewId, ...buildReviewMediaData(publicId, verified) },
                client,
            );
        });
    }

    async function addMedia(customer, reviewId, { assetId }) {
        await assertOwnReview(customer, reviewId);
        const publicId = buildMediaPublicId(
            MEDIA_SCOPES.REVIEW,
            reviewId,
            assetId,
        );
        await verifier.assertAssetIsFree(publicId);
        const verified = await verifier.readVerifiedMedia(reviewId, publicId);

        try {
            const media = await writeMedia(reviewId, publicId, verified);
            return { media: presentReviewMedia(media) };
        } catch (error) {
            if (error.code === ERROR_CODES.REVIEW_MEDIA_LIMIT_REACHED) {
                await verifier.destroyAsset(publicId, verified.kind, {
                    reviewId,
                    reason: error.code,
                });
            }
            throw error;
        }
    }

    return Object.freeze({ addMedia });
}

export const reviewMediaService = createReviewMediaService();
