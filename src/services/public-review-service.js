import { REVIEW_COMMENT_TYPES } from "../constants/review.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { presentReviewMedia } from "../modules/media/review-media-verifier.js";
import { publicCatalogRepository as defaultPublicCatalogRepository } from "../repositories/public-catalog-repository.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";
import { presentReview } from "./review-service.js";

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    );
}

export function readFirstName(fullName) {
    return fullName.trim().split(/\s+/)[0] ?? "";
}

function presentMediaList(media) {
    return media.map((item) => {
        const presented = presentReviewMedia(item);
        return { ...presented, createdAt: presented.createdAt.toISOString() };
    });
}

function presentReply(comments) {
    const reply = comments.find(
        ({ type }) => type === REVIEW_COMMENT_TYPES.MANAGER_REPLY,
    );
    if (!reply) {
        return null;
    }
    return { content: reply.content, createdAt: reply.createdAt.toISOString() };
}

function presentAuthorComments(comments) {
    return comments
        .filter(({ type }) => type === REVIEW_COMMENT_TYPES.AUTHOR_COMMENT)
        .map((comment) => ({
            id: comment.id,
            content: comment.content,
            createdAt: comment.createdAt.toISOString(),
            media: presentMediaList(comment.media),
        }));
}

export function presentPublicReview(review, viewer = null) {
    const { overallScore, scores, comment } = presentReview(review);
    return {
        id: review.id,
        overallScore,
        scores,
        comment,
        createdAt: review.createdAt.toISOString(),
        authorFirstName: readFirstName(review.user.fullName),
        roomTypeName: review.reservationRoom.roomTypeNameSnapshot,
        isOwn: viewer?.id === review.userId,
        media: presentMediaList(review.media),
        reply: presentReply(review.comments),
        authorComments: presentAuthorComments(review.comments),
    };
}

export function createPublicReviewService({
    publicCatalogRepository = defaultPublicCatalogRepository,
    reviewRepository = defaultReviewRepository,
} = {}) {
    async function listHotelReviews(hotelId, { page, pageSize }, viewer) {
        const hotel =
            await publicCatalogRepository.findPublishedHotelId(hotelId);
        if (!hotel) {
            throw createHotelNotFoundError();
        }
        const [reviews, total] = await Promise.all([
            reviewRepository.listVisibleByHotel(
                hotel.id,
                getSkipTake({ page, pageSize }),
            ),
            reviewRepository.countVisibleByHotel(hotel.id),
        ]);
        return {
            items: reviews.map((review) => presentPublicReview(review, viewer)),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    return Object.freeze({ listHotelReviews });
}

export const publicReviewService = createPublicReviewService();
