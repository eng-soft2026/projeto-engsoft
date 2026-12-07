import {
    MEDIA_KINDS,
    MEDIA_RESOURCE_TYPES,
    MEDIA_SCOPES,
} from "../../constants/media.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../../lib/errors.js";
import { serializeError } from "../../lib/logger.js";
import { isUniqueConstraintViolation } from "../../lib/prisma-errors.js";
import { CLOUDINARY_DESTROY_RESULTS } from "./cloudinary-gateway.js";
import { validateStoredReviewMedia } from "./media-rules.js";

const LOOKUP_KINDS = Object.freeze([MEDIA_KINDS.IMAGE, MEDIA_KINDS.VIDEO]);

function createMediaNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.MEDIA_NOT_FOUND,
        "Mídia não encontrada. Envie o arquivo antes de registrá-lo.",
    );
}

export function createMediaInUseError() {
    return new ConflictError(
        ERROR_CODES.MEDIA_IN_USE,
        "Esta mídia já está registrada.",
    );
}

function toDurationSeconds(kind, duration) {
    return kind === MEDIA_KINDS.VIDEO ? duration.toFixed(2) : null;
}

export function buildReviewMediaData(publicId, { kind, resource }) {
    return {
        type: kind,
        cloudinaryPublicId: publicId,
        url: resource.secureUrl,
        format: resource.format,
        bytes: resource.bytes,
        width: resource.width ?? null,
        height: resource.height ?? null,
        durationSeconds: toDurationSeconds(kind, resource.duration),
    };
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

export function createReviewMediaVerifier({
    cloudinaryGateway,
    mediaReferenceRepository,
    reviewMediaRepository,
    getLimits,
    logger,
}) {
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

    return Object.freeze({
        destroyAsset,
        readVerifiedMedia,
        assertAssetIsFree,
        insertMedia,
    });
}
