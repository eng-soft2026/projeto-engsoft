import { describe, expect, it, vi } from "vitest";
import { getMediaLimits } from "../../src/config/media.js";
import { createReviewCommentService } from "../../src/services/review-comment-service.js";

const REVIEW_ID = "2a4e9e21-5d0b-4c6a-8b7d-7a1c9f333f1c";
const IMAGE_ASSET_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const VIDEO_ASSET_ID = "4a2d3b5f-9c8e-4d7b-8a32-6e1c8b2d0a44";
const IMAGE_PUBLIC_ID = `reviews/${REVIEW_ID}/${IMAGE_ASSET_ID}`;
const VIDEO_PUBLIC_ID = `reviews/${REVIEW_ID}/${VIDEO_ASSET_ID}`;
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const CREATED_AT = new Date("2026-12-07T12:00:00.000Z");

const AUTHOR = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const OTHER_CUSTOMER = Object.freeze({ id: "customer-2", role: "CUSTOMER" });

const IMAGE_RESOURCE = Object.freeze({
    publicId: IMAGE_PUBLIC_ID,
    resourceType: "image",
    format: "JPG",
    bytes: 204_800,
    width: 1600,
    height: 900,
    duration: null,
    secureUrl: `https://res.cloudinary.com/demo/image/upload/v1/${IMAGE_PUBLIC_ID}.jpg`,
});

const VIDEO_RESOURCE = Object.freeze({
    publicId: VIDEO_PUBLIC_ID,
    resourceType: "video",
    format: "mp4",
    bytes: 2_048_000,
    width: 1280,
    height: 720,
    duration: 9.5,
    secureUrl: `https://res.cloudinary.com/demo/video/upload/v1/${VIDEO_PUBLIC_ID}.mp4`,
});

function decimal(value) {
    return { toFixed: (places) => Number(value).toFixed(places) };
}

function createWorld({
    resources = {
        [`image:${IMAGE_PUBLIC_ID}`]: IMAGE_RESOURCE,
        [`video:${VIDEO_PUBLIC_ID}`]: VIDEO_RESOURCE,
    },
    referencedOutside = [],
    referencedInTransaction = referencedOutside,
    mediaCreateError = null,
} = {}) {
    const calls = [];
    const reviewMediaRepository = {
        findReviewAuthor: vi.fn(async (id) =>
            id === REVIEW_ID ? { id, userId: AUTHOR.id } : null,
        ),
        lockReview: vi.fn(async () => calls.push("lock")),
        countByReview: vi.fn(),
        create: vi.fn(async (data) => {
            if (mediaCreateError) {
                throw mediaCreateError;
            }
            calls.push(`media:${data.cloudinaryPublicId}`);
            return {
                id: `media-${calls.length}`,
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
    const reviewCommentRepository = {
        createAuthorComment: vi.fn(async (data) => {
            calls.push("comment");
            return { id: "comment-1", ...data, createdAt: CREATED_AT };
        }),
    };
    const mediaReferenceRepository = {
        isPublicIdReferenced: vi.fn(async (scope, publicId, client) =>
            (client ? referencedInTransaction : referencedOutside).includes(
                publicId,
            ),
        ),
    };
    const cloudinaryGateway = {
        getResource: vi.fn(
            async ({ publicId, resourceType }) =>
                resources[`${resourceType}:${publicId}`] ?? null,
        ),
        destroy: vi.fn().mockResolvedValue("ok"),
    };
    const transactionRunner = {
        run: vi.fn((work) => work(TRANSACTION_CLIENT)),
    };
    const service = createReviewCommentService({
        reviewCommentRepository,
        reviewMediaRepository,
        mediaReferenceRepository,
        cloudinaryGateway,
        transactionRunner,
        getLimits: () => getMediaLimits({}),
        logger: { warn: vi.fn() },
    });
    return {
        service,
        calls,
        reviewMediaRepository,
        reviewCommentRepository,
        cloudinaryGateway,
        transactionRunner,
    };
}

describe("reviewCommentService.addComment", () => {
    it("records a text-only author comment without touching the review", async () => {
        const world = createWorld();

        const result = await world.service.addComment(AUTHOR, REVIEW_ID, {
            content: "Voltei e gostei!",
            assetIds: [],
        });

        expect(result).toEqual({
            comment: {
                id: "comment-1",
                reviewId: REVIEW_ID,
                authorUserId: AUTHOR.id,
                content: "Voltei e gostei!",
                createdAt: CREATED_AT,
                media: [],
            },
        });
        expect(
            world.reviewCommentRepository.createAuthorComment,
        ).toHaveBeenCalledWith(
            {
                reviewId: REVIEW_ID,
                authorUserId: AUTHOR.id,
                content: "Voltei e gostei!",
            },
            TRANSACTION_CLIENT,
        );
        expect(world.calls).toEqual(["lock", "comment"]);
        expect(world.cloudinaryGateway.getResource).not.toHaveBeenCalled();
    });

    it("links each verified media to the new comment in the same transaction", async () => {
        const world = createWorld();

        const result = await world.service.addComment(AUTHOR, REVIEW_ID, {
            content: "Voltei e gostei!",
            assetIds: [IMAGE_ASSET_ID, VIDEO_ASSET_ID],
        });

        expect(world.calls).toEqual([
            "lock",
            "comment",
            `media:${IMAGE_PUBLIC_ID}`,
            `media:${VIDEO_PUBLIC_ID}`,
        ]);
        expect(world.transactionRunner.run).toHaveBeenCalledTimes(1);
        expect(world.reviewMediaRepository.create).toHaveBeenNthCalledWith(
            2,
            {
                reviewId: REVIEW_ID,
                reviewCommentId: "comment-1",
                type: "VIDEO",
                cloudinaryPublicId: VIDEO_PUBLIC_ID,
                url: VIDEO_RESOURCE.secureUrl,
                format: "mp4",
                bytes: 2_048_000,
                width: 1280,
                height: 720,
                durationSeconds: "9.50",
            },
            TRANSACTION_CLIENT,
        );
        expect(result.comment.media).toEqual([
            expect.objectContaining({ type: "IMAGE", format: "jpg" }),
            expect.objectContaining({
                type: "VIDEO",
                durationSeconds: "9.50",
            }),
        ]);
        expect(
            world.reviewMediaRepository.countByReview,
        ).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND to a customer who is not the author", async () => {
        const world = createWorld();

        await expect(
            world.service.addComment(OTHER_CUSTOMER, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
        expect(world.cloudinaryGateway.getResource).not.toHaveBeenCalled();
    });

    it("refuses an invalid real media, destroys it and records nothing", async () => {
        const world = createWorld({
            resources: {
                [`image:${IMAGE_PUBLIC_ID}`]: {
                    ...IMAGE_RESOURCE,
                    format: "png",
                },
            },
        });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "INVALID_MEDIA_TYPE" });
        expect(world.cloudinaryGateway.destroy).toHaveBeenCalledWith({
            publicId: IMAGE_PUBLIC_ID,
            resourceType: "image",
        });
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
    });

    it("refuses a real video longer than 10 seconds", async () => {
        const world = createWorld({
            resources: {
                [`video:${VIDEO_PUBLIC_ID}`]: {
                    ...VIDEO_RESOURCE,
                    duration: 10.5,
                },
            },
        });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [VIDEO_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "VIDEO_TOO_LONG" });
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
    });

    it("answers 404 MEDIA_NOT_FOUND when a file was not uploaded", async () => {
        const world = createWorld({ resources: {} });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "MEDIA_NOT_FOUND" });
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
    });

    it("refuses an asset already registered without destroying it", async () => {
        const world = createWorld({ referencedOutside: [IMAGE_PUBLIC_ID] });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
        expect(world.cloudinaryGateway.destroy).not.toHaveBeenCalled();
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
    });

    it("rechecks the asset inside the transaction before creating the comment", async () => {
        const world = createWorld({
            referencedOutside: [],
            referencedInTransaction: [VIDEO_PUBLIC_ID],
        });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID, VIDEO_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
        expect(
            world.reviewCommentRepository.createAuthorComment,
        ).not.toHaveBeenCalled();
    });

    it("translates a concurrent duplicate (P2002) into 409 MEDIA_IN_USE", async () => {
        const duplicate = Object.assign(new Error("Unique constraint"), {
            code: "P2002",
        });
        const world = createWorld({ mediaCreateError: duplicate });

        await expect(
            world.service.addComment(AUTHOR, REVIEW_ID, {
                content: "Voltei e gostei!",
                assetIds: [IMAGE_ASSET_ID],
            }),
        ).rejects.toMatchObject({ code: "MEDIA_IN_USE" });
    });
});
