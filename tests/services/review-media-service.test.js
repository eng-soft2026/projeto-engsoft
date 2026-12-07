import { describe, expect, it, vi } from "vitest";
import { getMediaLimits } from "../../src/config/media.js";
import { MAX_REVIEW_MEDIA } from "../../src/constants/media.js";
import { createReviewMediaService } from "../../src/services/review-media-service.js";

const REVIEW_ID = "2a4e9e21-5d0b-4c6a-8b7d-7a1c9f333f1c";
const ASSET_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const PUBLIC_ID = `reviews/${REVIEW_ID}/${ASSET_ID}`;
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const CREATED_AT = new Date("2026-12-07T12:00:00.000Z");

const AUTHOR = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const OTHER_CUSTOMER = Object.freeze({ id: "customer-2", role: "CUSTOMER" });

const IMAGE_RESOURCE = Object.freeze({
    publicId: PUBLIC_ID,
    resourceType: "image",
    format: "JPG",
    bytes: 204_800,
    width: 1600,
    height: 900,
    duration: null,
    secureUrl: `https://res.cloudinary.com/demo/image/upload/v1/${PUBLIC_ID}.jpg`,
});

const VIDEO_RESOURCE = Object.freeze({
    publicId: PUBLIC_ID,
    resourceType: "video",
    format: "mp4",
    bytes: 2_048_000,
    width: 1280,
    height: 720,
    duration: 9.5,
    secureUrl: `https://res.cloudinary.com/demo/video/upload/v1/${PUBLIC_ID}.mp4`,
});

function decimal(value) {
    return { toFixed: (places) => Number(value).toFixed(places) };
}

function createWorld({
    image = IMAGE_RESOURCE,
    video = null,
    mediaCount = 0,
    isReferenced = false,
    isReferencedInTransaction = isReferenced,
    createError = null,
} = {}) {
    const calls = [];
    const reviewMediaRepository = {
        findReviewAuthor: vi.fn(async (id) =>
            id === REVIEW_ID ? { id, userId: AUTHOR.id } : null,
        ),
        lockReview: vi.fn(async () => calls.push("lock")),
        countByReview: vi.fn(async () => mediaCount),
        create: vi.fn(async (data) => {
            if (createError) {
                throw createError;
            }
            calls.push("create");
            return {
                id: "media-1",
                reviewId: data.reviewId,
                type: data.type,
                url: data.url,
                format: data.format,
                bytes: data.bytes,
                width: data.width,
                height: data.height,
                durationSeconds:
                    data.durationSeconds === null
                        ? null
                        : decimal(data.durationSeconds),
                createdAt: CREATED_AT,
            };
        }),
    };
    const mediaReferenceRepository = {
        isPublicIdReferenced: vi.fn(async (scope, publicId, client) =>
            client ? isReferencedInTransaction : isReferenced,
        ),
    };
    const cloudinaryGateway = {
        getResource: vi.fn(async ({ resourceType }) =>
            resourceType === "image" ? image : video,
        ),
        destroy: vi.fn().mockResolvedValue("ok"),
    };
    const transactionRunner = {
        run: vi.fn((work) => work(TRANSACTION_CLIENT)),
    };
    const logger = { warn: vi.fn() };
    const service = createReviewMediaService({
        reviewMediaRepository,
        mediaReferenceRepository,
        cloudinaryGateway,
        transactionRunner,
        getLimits: () => getMediaLimits({}),
        logger,
    });
    return {
        service,
        calls,
        reviewMediaRepository,
        mediaReferenceRepository,
        cloudinaryGateway,
        logger,
    };
}

describe("reviewMediaService.addMedia", () => {
    it("registers a JPG image with the metadata read from Cloudinary", async () => {
        const world = createWorld();

        const result = await world.service.addMedia(AUTHOR, REVIEW_ID, {
            assetId: ASSET_ID,
        });

        expect(result).toEqual({
            media: {
                id: "media-1",
                reviewId: REVIEW_ID,
                type: "IMAGE",
                url: IMAGE_RESOURCE.secureUrl,
                format: "jpg",
                bytes: 204_800,
                width: 1600,
                height: 900,
                durationSeconds: null,
                createdAt: CREATED_AT,
            },
        });
        expect(world.reviewMediaRepository.create).toHaveBeenCalledWith(
            {
                reviewId: REVIEW_ID,
                type: "IMAGE",
                cloudinaryPublicId: PUBLIC_ID,
                url: IMAGE_RESOURCE.secureUrl,
                format: "jpg",
                bytes: 204_800,
                width: 1600,
                height: 900,
                durationSeconds: null,
            },
            TRANSACTION_CLIENT,
        );
        expect(world.calls).toEqual(["lock", "create"]);
        expect(result.media).not.toHaveProperty("cloudinaryPublicId");
    });

    it("registers a video found under the video resource type", async () => {
        const world = createWorld({ image: null, video: VIDEO_RESOURCE });

        const result = await world.service.addMedia(AUTHOR, REVIEW_ID, {
            assetId: ASSET_ID,
        });

        expect(result.media).toMatchObject({
            type: "VIDEO",
            format: "mp4",
            durationSeconds: "9.50",
        });
        expect(world.cloudinaryGateway.getResource).toHaveBeenNthCalledWith(2, {
            publicId: PUBLIC_ID,
            resourceType: "video",
        });
        expect(world.reviewMediaRepository.create).toHaveBeenCalledWith(
            expect.objectContaining({ durationSeconds: "9.50" }),
            TRANSACTION_CLIENT,
        );
    });

    it("accepts the fourth media", async () => {
        const world = createWorld({ mediaCount: MAX_REVIEW_MEDIA - 1 });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).resolves.toMatchObject({ media: { id: "media-1" } });
    });

    it("refuses the fifth media and destroys the uploaded asset", async () => {
        const world = createWorld({ mediaCount: MAX_REVIEW_MEDIA });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "REVIEW_MEDIA_LIMIT_REACHED" });
        expect(world.reviewMediaRepository.create).not.toHaveBeenCalled();
        expect(world.cloudinaryGateway.destroy).toHaveBeenCalledWith({
            publicId: PUBLIC_ID,
            resourceType: "image",
        });
    });

    it("refuses a real video longer than 10 seconds and destroys it", async () => {
        const world = createWorld({
            image: null,
            video: { ...VIDEO_RESOURCE, duration: 12.3 },
        });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "VIDEO_TOO_LONG" });
        expect(world.cloudinaryGateway.destroy).toHaveBeenCalledWith({
            publicId: PUBLIC_ID,
            resourceType: "video",
        });
        expect(world.reviewMediaRepository.create).not.toHaveBeenCalled();
    });

    it("refuses a video whose duration Cloudinary does not report", async () => {
        const world = createWorld({
            image: null,
            video: { ...VIDEO_RESOURCE, duration: null },
        });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "INVALID_MEDIA_TYPE" });
        expect(world.cloudinaryGateway.destroy).toHaveBeenCalled();
    });

    it("refuses an invalid real format and destroys it", async () => {
        const world = createWorld({
            image: { ...IMAGE_RESOURCE, format: "png" },
        });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "INVALID_MEDIA_TYPE" });
        expect(world.cloudinaryGateway.destroy).toHaveBeenCalledWith({
            publicId: PUBLIC_ID,
            resourceType: "image",
        });
    });

    it("answers 404 REVIEW_NOT_FOUND for a review of another customer", async () => {
        const world = createWorld();

        await expect(
            world.service.addMedia(OTHER_CUSTOMER, REVIEW_ID, {
                assetId: ASSET_ID,
            }),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
        expect(world.cloudinaryGateway.getResource).not.toHaveBeenCalled();
    });

    it("answers 404 MEDIA_NOT_FOUND when the file was not uploaded", async () => {
        const world = createWorld({ image: null, video: null });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "MEDIA_NOT_FOUND" });
        expect(world.cloudinaryGateway.destroy).not.toHaveBeenCalled();
    });

    it("refuses an asset already registered without destroying it", async () => {
        const world = createWorld({ isReferenced: true });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
        expect(world.cloudinaryGateway.getResource).not.toHaveBeenCalled();
        expect(world.cloudinaryGateway.destroy).not.toHaveBeenCalled();
    });

    it("translates a concurrent duplicate (P2002) into 409 MEDIA_IN_USE", async () => {
        const world = createWorld({
            createError: Object.assign(new Error("duplicate"), {
                code: "P2002",
            }),
        });

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
        expect(world.cloudinaryGateway.destroy).not.toHaveBeenCalled();
    });

    it("only logs when Cloudinary fails to destroy a refused asset", async () => {
        const world = createWorld({ mediaCount: MAX_REVIEW_MEDIA });
        world.cloudinaryGateway.destroy.mockRejectedValue(new Error("down"));

        await expect(
            world.service.addMedia(AUTHOR, REVIEW_ID, { assetId: ASSET_ID }),
        ).rejects.toMatchObject({ code: "REVIEW_MEDIA_LIMIT_REACHED" });
        expect(world.logger.warn).toHaveBeenCalledWith(
            "Cloudinary asset not destroyed",
            expect.objectContaining({ reviewId: REVIEW_ID }),
        );
    });
});
