import {
    getCloudinaryConfig,
    isCloudinaryConfigured,
} from "../config/cloudinary.js";
import {
    MEDIA_RESOURCE_TYPES,
    MEDIA_SCOPE_FOLDERS,
    MEDIA_SCOPE_KINDS,
    MEDIA_SCOPES,
} from "../constants/media.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    CLOUDINARY_DESTROY_RESULTS,
    cloudinaryGateway as defaultCloudinaryGateway,
} from "../modules/media/cloudinary-gateway.js";
import { mediaReferenceRepository as defaultMediaReferenceRepository } from "../repositories/media-reference-repository.js";

export const ORPHAN_UPLOAD_GRACE_MS = 24 * 60 * 60 * 1000;

export const MEDIA_CLEANUP_PAGE_SIZE = 500;

export const MEDIA_CLEANUP_MAX_PAGES = 20;

export const MEDIA_CLEANUP_TARGETS = Object.freeze(
    Object.values(MEDIA_SCOPES).flatMap((scope) =>
        MEDIA_SCOPE_KINDS[scope].map((kind) =>
            Object.freeze({
                scope,
                prefix: `${MEDIA_SCOPE_FOLDERS[scope]}/`,
                resourceType: MEDIA_RESOURCE_TYPES[kind],
            }),
        ),
    ),
);

const REMOVED_DESTROY_RESULTS = new Set([
    CLOUDINARY_DESTROY_RESULTS.OK,
    CLOUDINARY_DESTROY_RESULTS.NOT_FOUND,
]);

export function createMediaCleanupService({
    cloudinaryGateway = defaultCloudinaryGateway,
    mediaReferenceRepository = defaultMediaReferenceRepository,
    getConfig = getCloudinaryConfig,
    clock = () => new Date(),
    graceMs = ORPHAN_UPLOAD_GRACE_MS,
    pageSize = MEDIA_CLEANUP_PAGE_SIZE,
    maxPages = MEDIA_CLEANUP_MAX_PAGES,
    logger = defaultLogger,
} = {}) {
    function isEnabled() {
        return isCloudinaryConfigured(getConfig());
    }

    async function destroyOrphan(publicId, resourceType) {
        try {
            const result = await cloudinaryGateway.destroy({
                publicId,
                resourceType,
            });
            if (REMOVED_DESTROY_RESULTS.has(result)) {
                return true;
            }
            logger.warn("Orphan media not removed", {
                publicId,
                resourceType,
                result,
            });
            return false;
        } catch (error) {
            logger.warn("Orphan media not removed", {
                publicId,
                resourceType,
                error: serializeError(error),
            });
            return false;
        }
    }

    async function cleanPage({ scope, resourceType }, resources, cutoff) {
        const candidates = resources
            .filter((resource) => resource.createdAt < cutoff)
            .map((resource) => resource.publicId);
        if (candidates.length === 0) {
            return { removedCount: 0, failedCount: 0 };
        }
        const referenced = new Set(
            await mediaReferenceRepository.listReferencedPublicIds(
                scope,
                candidates,
            ),
        );
        let removedCount = 0;
        let failedCount = 0;
        for (const publicId of candidates) {
            if (referenced.has(publicId)) {
                continue;
            }
            if (await destroyOrphan(publicId, resourceType)) {
                removedCount += 1;
            } else {
                failedCount += 1;
            }
        }
        return { removedCount, failedCount };
    }

    async function cleanTarget(target, cutoff) {
        const totals = { removedCount: 0, failedCount: 0 };
        let nextCursor = null;
        let pageCount = 0;
        do {
            const page = await cloudinaryGateway.listResources({
                resourceType: target.resourceType,
                prefix: target.prefix,
                nextCursor,
                maxResults: pageSize,
            });
            const result = await cleanPage(target, page.resources, cutoff);
            totals.removedCount += result.removedCount;
            totals.failedCount += result.failedCount;
            nextCursor = page.nextCursor;
            pageCount += 1;
        } while (nextCursor && pageCount < maxPages);
        return totals;
    }

    return Object.freeze({
        isEnabled,

        async removeOrphanUploads() {
            if (!isEnabled()) {
                logger.warn("Media cleanup skipped", {
                    reason: "Cloudinary is not configured",
                });
                return { removedCount: 0, failedCount: 0 };
            }
            const cutoff = new Date(clock().getTime() - graceMs);
            let removedCount = 0;
            let failedCount = 0;
            for (const target of MEDIA_CLEANUP_TARGETS) {
                const result = await cleanTarget(target, cutoff);
                removedCount += result.removedCount;
                failedCount += result.failedCount;
            }
            logger.info("Media cleanup finished", {
                removedCount,
                failedCount,
            });
            return { removedCount, failedCount };
        },
    });
}

export const mediaCleanupService = createMediaCleanupService();
