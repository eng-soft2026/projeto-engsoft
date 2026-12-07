import { getPrisma } from "../lib/prisma.js";

export const REVIEW_MEDIA_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    type: true,
    url: true,
    format: true,
    bytes: true,
    width: true,
    height: true,
    durationSeconds: true,
    createdAt: true,
});

export function createReviewMediaRepository(getClient = getPrisma) {
    return Object.freeze({
        findReviewAuthor(id, client = getClient()) {
            return client.review.findUnique({
                where: { id },
                select: { id: true, userId: true },
            });
        },

        async lockReview(id, client) {
            await client.$queryRaw`SELECT id FROM review WHERE id = ${id} FOR UPDATE`;
        },

        countByReview(reviewId, client = getClient()) {
            return client.reviewMedia.count({
                where: { reviewId, reviewCommentId: null },
            });
        },

        create(
            {
                reviewId,
                type,
                cloudinaryPublicId,
                url,
                format,
                bytes,
                width,
                height,
                durationSeconds,
                reviewCommentId = null,
            },
            client = getClient(),
        ) {
            return client.reviewMedia.create({
                data: {
                    reviewId,
                    type,
                    cloudinaryPublicId,
                    url,
                    format,
                    bytes,
                    width,
                    height,
                    durationSeconds,
                    reviewCommentId,
                },
                select: REVIEW_MEDIA_FIELDS,
            });
        },
    });
}

export const reviewMediaRepository = createReviewMediaRepository();
