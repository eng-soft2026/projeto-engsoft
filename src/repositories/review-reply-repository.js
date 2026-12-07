import { REVIEW_COMMENT_TYPES } from "../constants/review.js";
import { getPrisma } from "../lib/prisma.js";

export const REVIEW_REPLY_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    authorUserId: true,
    content: true,
    createdAt: true,
});

const REVIEW_HOTEL_FIELDS = Object.freeze({
    id: true,
    userId: true,
    reservationRoom: {
        select: {
            room: {
                select: {
                    unit: {
                        select: {
                            hotel: {
                                select: {
                                    id: true,
                                    ownerUserId: true,
                                    managers: { select: { userId: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
});

export function createReviewReplyRepository(getClient = getPrisma) {
    return Object.freeze({
        async findReviewHotel(id, client = getClient()) {
            const review = await client.review.findUnique({
                where: { id },
                select: REVIEW_HOTEL_FIELDS,
            });
            if (!review) {
                return null;
            }
            return {
                id: review.id,
                userId: review.userId,
                hotel: review.reservationRoom.room.unit.hotel,
            };
        },

        async lockReview(id, client) {
            await client.$queryRaw`SELECT id FROM review WHERE id = ${id} FOR UPDATE`;
        },

        async hasManagerReply(reviewId, client = getClient()) {
            const reply = await client.reviewComment.findFirst({
                where: { reviewId, type: REVIEW_COMMENT_TYPES.MANAGER_REPLY },
                select: { id: true },
            });
            return reply !== null;
        },

        create({ reviewId, authorUserId, content }, client = getClient()) {
            return client.reviewComment.create({
                data: {
                    reviewId,
                    authorUserId,
                    type: REVIEW_COMMENT_TYPES.MANAGER_REPLY,
                    content,
                },
                select: REVIEW_REPLY_FIELDS,
            });
        },
    });
}

export const reviewReplyRepository = createReviewReplyRepository();
