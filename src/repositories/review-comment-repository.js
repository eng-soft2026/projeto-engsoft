import { REVIEW_COMMENT_TYPES } from "../constants/review.js";
import { getPrisma } from "../lib/prisma.js";

export const REVIEW_COMMENT_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    authorUserId: true,
    content: true,
    createdAt: true,
});

export function createReviewCommentRepository(getClient = getPrisma) {
    return Object.freeze({
        createAuthorComment(
            { reviewId, authorUserId, content },
            client = getClient(),
        ) {
            return client.reviewComment.create({
                data: {
                    reviewId,
                    authorUserId,
                    type: REVIEW_COMMENT_TYPES.AUTHOR_COMMENT,
                    content,
                },
                select: REVIEW_COMMENT_FIELDS,
            });
        },
    });
}

export const reviewCommentRepository = createReviewCommentRepository();
