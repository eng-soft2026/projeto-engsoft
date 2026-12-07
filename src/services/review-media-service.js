import { getMediaLimits } from "../config/media.js";
import {
    MAX_REVIEW_MEDIA,
    MEDIA_KINDS,
    MEDIA_RESOURCE_TYPES,
    MEDIA_SCOPES,
} from "../constants/media.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    CLOUDINARY_DESTROY_RESULTS,
    cloudinaryGateway as defaultCloudinaryGateway,
} from "../modules/media/cloudinary-gateway.js";
import {
    buildMediaPublicId,
    validateStoredReviewMedia,
} from "../modules/media/media-rules.js";
import { mediaReferenceRepository as defaultMediaReferenceRepository } from "../repositories/media-reference-repository.js";
import { reviewMediaRepository as defaultReviewMediaRepository } from "../repositories/review-media-repository.js";

const LOOKUP_KINDS = Object.freeze([MEDIA_KINDS.IMAGE, MEDIA_KINDS.VIDEO]);

function createReviewNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    );
}

function createMediaNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.MEDIA_NOT_FOUND,
        "Mídia não encontrada. Envie o arquivo antes de registrá-lo.",
    );
}

function createMediaInUseError() {
    return new ConflictError(
        ERROR_CODES.MEDIA_IN_USE,
        "Esta mídia já está registrada.",
    );
}

function createMediaLimitError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_MEDIA_LIMIT_REACHED,
        `A avaliação pode ter no máximo ${MAX_REVIEW_MEDIA} mídias.`,
    );
}

function toDurationSeconds(kind, duration) {
    return kind === MEDIA_KINDS.VIDEO ? duration.toFixed(2) : null;
}

export function presentReviewMedia(media) {
    return {
        id: media.id,
        reviewId: media.reviewId,
        type: media.type,
        url: media.url,
        format: media.format,
        bytes: media.bytes,
        width: media.width,
        height: media.height,
        durationSeconds: media.durationSeconds?.toFixed(2) ?? null,
        createdAt: media.createdAt,
    };
}

export function createReviewMediaService({
    reviewMediaRepository = defaultReviewMediaRepository,
    mediaReferenceRepository = defaultMediaReferenceRepository,
    cloudinaryGateway = defaultCloudinaryGateway,
    transactionRunner = defaultTransactionRunner,
    getLimits = getMediaLimits,
    logger = defaultLogger,
} = {}) {
    async function assertOwnReview(customer, reviewId) {
        const review = await reviewMediaRepository.findReviewAuthor(reviewId);
        if (!review || review.userId !== customer.id) {
            throw createReviewNotFoundError();
        }
    }

    async function destroyAsset(publicId, kind, context) {
        try {
            const result = await cloudinaryGateway.destroy({
                publicId,
                resourceType: MEDIA_RESOURCE_TYPES[kind],
            });
            if (
                result !== CLOUDINARY_DESTROY_RESULTS.OK &&
                result !== CLOUDINARY_DESTROY_RESULTS.NOT_FOUND
            ) {
                logger.warn("Cloudinary asset not destroyed", {
                    ...context,
                    result,
                });
            }
        } catch (error) {
            logger.warn("Cloudinary asset not destroyed", {
                ...context,
                error: serializeError(error),
            });
        }
    }

    async function findResource(publicId) {
        for (const kind of LOOKUP_KINDS) {
            const resource = await cloudinaryGateway.getResource({
                publicId,
                resourceType: MEDIA_RESOURCE_TYPES[kind],
            });
            if (resource) {
                return { kind, resource };
            }
        }
        throw createMediaNotFoundError();
    }

    async function readVerifiedMedia(reviewId, publicId) {
        const { kind, resource } = await findResource(publicId);
        try {
            const format = validateStoredReviewMedia(
                resource,
                kind,
                getLimits(),
            );
            return { kind, resource: { ...resource, format } };
        } catch (error) {
            await destroyAsset(publicId, kind, {
                reviewId,
                reason: error.code,
            });
            throw error;
        }
    }

    async function assertAssetIsFree(publicId, client) {
        const isReferenced =
            await mediaReferenceRepository.isPublicIdReferenced(
                MEDIA_SCOPES.REVIEW,
                publicId,
                client,
            );
        if (isReferenced) {
            throw createMediaInUseError();
        }
    }

    async function insertMedia(data, client) {
        try {
            return await reviewMediaRepository.create(data, client);
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createMediaInUseError();
            }
            throw error;
        }
    }

    function writeMedia(reviewId, publicId, { kind, resource }) {
        return transactionRunner.run(async (client) => {
            await reviewMediaRepository.lockReview(reviewId, client);
            await assertAssetIsFree(publicId, client);
            const count = await reviewMediaRepository.countByReview(
                reviewId,
                client,
            );
            if (count >= MAX_REVIEW_MEDIA) {
                throw createMediaLimitError();
            }
            return insertMedia(
                {
                    reviewId,
                    type: kind,
                    cloudinaryPublicId: publicId,
                    url: resource.secureUrl,
                    format: resource.format,
                    bytes: resource.bytes,
                    width: resource.width ?? null,
                    height: resource.height ?? null,
                    durationSeconds: toDurationSeconds(kind, resource.duration),
                },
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
        await assertAssetIsFree(publicId);
        const verified = await readVerifiedMedia(reviewId, publicId);

        try {
            const media = await writeMedia(reviewId, publicId, verified);
            return { media: presentReviewMedia(media) };
        } catch (error) {
            if (error.code === ERROR_CODES.REVIEW_MEDIA_LIMIT_REACHED) {
                await destroyAsset(publicId, verified.kind, {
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
