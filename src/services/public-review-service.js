import {
    REVIEW_COMMENT_TYPES,
    REVIEW_CRITERION_FIELDS,
} from "../constants/review.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { presentReviewMedia } from "../modules/media/review-media-verifier.js";
import {
    presentAggregateRating,
    roundRatingAverage,
} from "../modules/reviews/review-rating.js";
import { publicCatalogRepository as defaultPublicCatalogRepository } from "../repositories/public-catalog-repository.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";
import { dateToCalendarDate } from "../utils/calendar-date.js";
import { presentReview } from "./review-service.js";

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    );
}

export function formatAuthorName(fullName) {
    const [firstName = "", ...otherNames] = fullName.trim().split(/\s+/);
    const lastName = otherNames.at(-1);
    if (!lastName) {
        return firstName;
    }
    return `${firstName} ${lastName.charAt(0).toUpperCase()}.`;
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
        authorName: formatAuthorName(review.user.name),
        roomTypeName: review.reservationRoom.roomTypeNameSnapshot,
        stayCheckOut: dateToCalendarDate(
            review.reservationRoom.reservation.checkOut,
        ),
        isOwn: viewer?.id === review.userId,
        media: presentMediaList(review.media),
        reply: presentReply(review.comments),
        authorComments: presentAuthorComments(review.comments),
    };
}

export function presentCriteriaAverages(groups) {
    const averages = new Map(
        groups.map(({ criterion, _avg }) => [criterion, _avg.score]),
    );
    return Object.fromEntries(
        Object.entries(REVIEW_CRITERION_FIELDS).map(([field, criterion]) => {
            const average = averages.get(criterion);
            const hasAverage = average !== null && average !== undefined;
            return [field, hasAverage ? roundRatingAverage(average) : null];
        }),
    );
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
        const [reviews, total, rating, criteria] = await Promise.all([
            reviewRepository.listVisibleByHotel(
                hotel.id,
                getSkipTake({ page, pageSize }),
            ),
            reviewRepository.countVisibleByHotel(hotel.id),
            reviewRepository.summarizeByHotel(hotel.id),
            reviewRepository.averageScoresByHotel(hotel.id),
        ]);
        return {
            items: reviews.map((review) => presentPublicReview(review, viewer)),
            summary: {
                ...presentAggregateRating(rating),
                criteria: presentCriteriaAverages(criteria),
            },
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    return Object.freeze({ listHotelReviews });
}

export const publicReviewService = createPublicReviewService();
