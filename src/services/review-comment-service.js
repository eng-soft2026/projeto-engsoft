import { getMediaLimits } from "../config/media.js";
import { MEDIA_SCOPES } from "../constants/media.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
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
import { reviewCommentRepository as defaultReviewCommentRepository } from "../repositories/review-comment-repository.js";
import { reviewMediaRepository as defaultReviewMediaRepository } from "../repositories/review-media-repository.js";

function createReviewNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    );
}

export function presentReviewComment(comment, media) {
    return {
        id: comment.id,
        reviewId: comment.reviewId,
        authorUserId: comment.authorUserId,
        content: comment.content,
        createdAt: comment.createdAt,
        media: media.map(presentReviewMedia),
    };
}

export function createReviewCommentService({
    reviewCommentRepository = defaultReviewCommentRepository,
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

    async function readAllVerifiedMedia(reviewId, publicIds) {
        const verifiedMedia = [];
        for (const publicId of publicIds) {
            await verifier.assertAssetIsFree(publicId);
            const verified = await verifier.readVerifiedMedia(
                reviewId,
                publicId,
            );
            verifiedMedia.push({ publicId, verified });
        }
        return verifiedMedia;
    }

    function writeComment(customer, reviewId, content, verifiedMedia) {
        return transactionRunner.run(async (client) => {
            await reviewMediaRepository.lockReview(reviewId, client);
            for (const { publicId } of verifiedMedia) {
                await verifier.assertAssetIsFree(publicId, client);
            }
            const comment = await reviewCommentRepository.createAuthorComment(
                { reviewId, authorUserId: customer.id, content },
                client,
            );
            const media = [];
            for (const { publicId, verified } of verifiedMedia) {
                const created = await verifier.insertMedia(
                    {
                        reviewId,
                        reviewCommentId: comment.id,
                        ...buildReviewMediaData(publicId, verified),
                    },
                    client,
                );
                media.push(created);
            }
            return { comment, media };
        });
    }

    async function addComment(customer, reviewId, { content, assetIds }) {
        await assertOwnReview(customer, reviewId);
        const publicIds = assetIds.map((assetId) =>
            buildMediaPublicId(MEDIA_SCOPES.REVIEW, reviewId, assetId),
        );
        const verifiedMedia = await readAllVerifiedMedia(reviewId, publicIds);
        const { comment, media } = await writeComment(
            customer,
            reviewId,
            content,
            verifiedMedia,
        );
        return { comment: presentReviewComment(comment, media) };
    }

    return Object.freeze({ addComment });
}

export const reviewCommentService = createReviewCommentService();
