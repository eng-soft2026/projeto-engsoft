import { describe, expect, it, vi } from "vitest";
import {
    createMediaCleanupService,
    MEDIA_CLEANUP_TARGETS,
} from "../../src/services/media-cleanup-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const NOW = "2026-01-10T12:00:00.000Z";
const OLD = "2026-01-08T12:00:00.000Z";
const RECENT = "2026-01-10T06:00:00.000Z";
const CONFIG = Object.freeze({
    cloudName: "demo-cloud",
    apiKey: "chave-publica",
    apiSecret: "segredo-de-teste",
});

function createFakeGateway(assets) {
    const stored = new Map(
        assets.map((asset) => [
            `${asset.resourceType}:${asset.publicId}`,
            { ...asset, createdAt: new Date(asset.createdAt) },
        ]),
    );
    return {
        stored,
        listResources: vi.fn(
            async ({ resourceType, prefix, nextCursor, maxResults }) => {
                const matching = [...stored.values()]
                    .filter(
                        (asset) =>
                            asset.resourceType === resourceType &&
                            asset.publicId.startsWith(prefix) &&
                            (!nextCursor || asset.publicId > nextCursor),
                    )
                    .sort((a, b) => a.publicId.localeCompare(b.publicId));
                const resources = matching.slice(0, maxResults);
                const hasMore = matching.length > maxResults;
                return {
                    resources,
                    nextCursor: hasMore ? resources.at(-1).publicId : null,
                };
            },
        ),
        destroy: vi.fn(async ({ publicId, resourceType }) => {
            const key = `${resourceType}:${publicId}`;
            if (!stored.has(key)) {
                return "not found";
            }
            stored.delete(key);
            return "ok";
        }),
    };
}

function createFakeReferences(referencedIds) {
    return {
        listReferencedPublicIds: vi.fn(async (scope, publicIds) =>
            publicIds.filter((publicId) => referencedIds.includes(publicId)),
        ),
    };
}

function buildService({
    assets = [],
    referencedIds = [],
    config = CONFIG,
    pageSize,
    maxPages,
} = {}) {
    const cloudinaryGateway = createFakeGateway(assets);
    const mediaReferenceRepository = createFakeReferences(referencedIds);
    const logger = { info: vi.fn(), warn: vi.fn() };
    const clock = createFakeClock(NOW);
    const service = createMediaCleanupService({
        cloudinaryGateway,
        mediaReferenceRepository,
        getConfig: () => config,
        clock: clock.now,
        logger,
        ...(pageSize ? { pageSize } : {}),
        ...(maxPages ? { maxPages } : {}),
    });
    return { service, cloudinaryGateway, mediaReferenceRepository, logger };
}

describe("mediaCleanupService", () => {
    it("removes an old upload that no image table references", async () => {
        const { service, cloudinaryGateway } = buildService({
            assets: [
                {
                    publicId: "hotels/h1/orfao",
                    resourceType: "image",
                    createdAt: OLD,
                },
            ],
        });

        const result = await service.removeOrphanUploads();

        expect(result).toEqual({ removedCount: 1, failedCount: 0 });
        expect(cloudinaryGateway.destroy).toHaveBeenCalledWith({
            publicId: "hotels/h1/orfao",
            resourceType: "image",
        });
        expect(cloudinaryGateway.stored.size).toBe(0);
    });

    it("keeps referenced uploads and uploads still inside the grace period", async () => {
        const { service, cloudinaryGateway, mediaReferenceRepository } =
            buildService({
                assets: [
                    {
                        publicId: "units/u1/registrada",
                        resourceType: "image",
                        createdAt: OLD,
                    },
                    {
                        publicId: "reviews/r1/recente",
                        resourceType: "video",
                        createdAt: RECENT,
                    },
                ],
                referencedIds: ["units/u1/registrada"],
            });

        const result = await service.removeOrphanUploads();

        expect(result).toEqual({ removedCount: 0, failedCount: 0 });
        expect(cloudinaryGateway.destroy).not.toHaveBeenCalled();
        expect(
            mediaReferenceRepository.listReferencedPublicIds,
        ).toHaveBeenCalledWith("UNIT", ["units/u1/registrada"]);
        expect(cloudinaryGateway.stored.size).toBe(2);
    });

    it("lists every scope folder with its resource types", async () => {
        const { service, cloudinaryGateway } = buildService();

        await service.removeOrphanUploads();

        const listed = cloudinaryGateway.listResources.mock.calls.map(
            ([options]) => [options.prefix, options.resourceType],
        );
        expect(listed).toEqual([
            ["hotels/", "image"],
            ["units/", "image"],
            ["room-types/", "image"],
            ["reviews/", "image"],
            ["reviews/", "video"],
        ]);
        expect(MEDIA_CLEANUP_TARGETS).toHaveLength(5);
    });

    it("is idempotent: a second run removes nothing", async () => {
        const { service, cloudinaryGateway } = buildService({
            assets: [
                {
                    publicId: "room-types/t1/orfao",
                    resourceType: "image",
                    createdAt: OLD,
                },
                {
                    publicId: "room-types/t1/registrada",
                    resourceType: "image",
                    createdAt: OLD,
                },
            ],
            referencedIds: ["room-types/t1/registrada"],
        });

        const first = await service.removeOrphanUploads();
        const second = await service.removeOrphanUploads();

        expect(first).toEqual({ removedCount: 1, failedCount: 0 });
        expect(second).toEqual({ removedCount: 0, failedCount: 0 });
        expect(cloudinaryGateway.destroy).toHaveBeenCalledTimes(1);
    });

    it("counts an asset already gone from Cloudinary as removed", async () => {
        const { service, cloudinaryGateway } = buildService({
            assets: [
                {
                    publicId: "hotels/h1/orfao",
                    resourceType: "image",
                    createdAt: OLD,
                },
            ],
        });
        cloudinaryGateway.destroy.mockResolvedValueOnce("not found");

        const result = await service.removeOrphanUploads();

        expect(result).toEqual({ removedCount: 1, failedCount: 0 });
    });

    it("follows the listing cursor up to the page cap", async () => {
        const assets = ["a", "b", "c", "d", "e"].map((name) => ({
            publicId: `hotels/h1/${name}`,
            resourceType: "image",
            createdAt: OLD,
        }));
        const { service, cloudinaryGateway } = buildService({
            assets,
            pageSize: 2,
            maxPages: 2,
        });

        const result = await service.removeOrphanUploads();

        expect(result.removedCount).toBe(4);
        expect(cloudinaryGateway.stored.has("image:hotels/h1/e")).toBe(true);
        const hotelListings = cloudinaryGateway.listResources.mock.calls.filter(
            ([options]) => options.prefix === "hotels/",
        );
        expect(hotelListings.map(([options]) => options.nextCursor)).toEqual([
            null,
            "hotels/h1/b",
        ]);
    });

    it("keeps going when one destroy fails and logs it for the next run", async () => {
        const { service, cloudinaryGateway, logger } = buildService({
            assets: [
                {
                    publicId: "hotels/h1/falha",
                    resourceType: "image",
                    createdAt: OLD,
                },
                {
                    publicId: "hotels/h1/orfao",
                    resourceType: "image",
                    createdAt: OLD,
                },
            ],
        });
        cloudinaryGateway.destroy.mockRejectedValueOnce(
            new Error("Cloudinary down"),
        );

        const result = await service.removeOrphanUploads();

        expect(result).toEqual({ removedCount: 1, failedCount: 1 });
        expect(logger.warn).toHaveBeenCalledWith(
            "Orphan media not removed",
            expect.objectContaining({ publicId: "hotels/h1/falha" }),
        );
    });

    it("lets a listing failure reach the worker so the job is retried", async () => {
        const { service, cloudinaryGateway } = buildService();
        cloudinaryGateway.listResources.mockRejectedValueOnce(
            new Error("Cloudinary resource listing failed with status 420"),
        );

        await expect(service.removeOrphanUploads()).rejects.toThrow(
            "listing failed",
        );
    });

    it("skips the cleanup when Cloudinary is not configured", async () => {
        const { service, cloudinaryGateway } = buildService({
            config: { ...CONFIG, apiSecret: "" },
        });

        const result = await service.removeOrphanUploads();

        expect(service.isEnabled()).toBe(false);
        expect(result).toEqual({ removedCount: 0, failedCount: 0 });
        expect(cloudinaryGateway.listResources).not.toHaveBeenCalled();
    });
});
