import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { canManageHotel } from "../modules/hotels/hotel-access.js";
import {
    buildReviewRepliedEvent,
    noopReviewEventPublisher,
    reviewEventPublisher,
} from "../modules/reviews/review-events.js";
import { reviewReplyRepository as defaultReviewReplyRepository } from "../repositories/review-reply-repository.js";

function createReviewNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    );
}

function createReplyAlreadyExistsError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_REPLY_ALREADY_EXISTS,
        "Esta avaliação já tem uma resposta do hotel.",
    );
}

export function presentReviewReply(reply) {
    return {
        id: reply.id,
        reviewId: reply.reviewId,
        authorUserId: reply.authorUserId,
        content: reply.content,
        createdAt: reply.createdAt,
    };
}

export function createReviewReplyService({
    reviewReplyRepository = defaultReviewReplyRepository,
    transactionRunner = defaultTransactionRunner,
    reviewEvents = noopReviewEventPublisher,
    logger = defaultLogger,
} = {}) {
    async function loadManagedReview(manager, reviewId) {
        const review = await reviewReplyRepository.findReviewHotel(reviewId);
        if (!review || !canManageHotel(manager, review.hotel)) {
            throw createReviewNotFoundError();
        }
        return review;
    }

    async function publishEvent(event) {
        try {
            await reviewEvents.publish(event);
        } catch (error) {
            logger.error("Failed to publish review event", {
                type: event.type,
                error: serializeError(error),
            });
        }
    }

    function writeReply(manager, reviewId, content) {
        return transactionRunner.run(async (client) => {
            await reviewReplyRepository.lockReview(reviewId, client);
            const hasReply = await reviewReplyRepository.hasManagerReply(
                reviewId,
                client,
            );
            if (hasReply) {
                throw createReplyAlreadyExistsError();
            }
            return reviewReplyRepository.create(
                { reviewId, authorUserId: manager.id, content },
                client,
            );
        });
    }

    async function addReply(manager, reviewId, { content }) {
        const review = await loadManagedReview(manager, reviewId);
        const reply = await writeReply(manager, reviewId, content);
        await publishEvent(
            buildReviewRepliedEvent({
                reviewId,
                replyId: reply.id,
                hotelId: review.hotel.id,
                reviewAuthorUserId: review.userId,
                managerUserId: manager.id,
            }),
        );
        return { reply: presentReviewReply(reply) };
    }

    return Object.freeze({ addReply });
}

export const reviewReplyService = createReviewReplyService({
    reviewEvents: reviewEventPublisher,
});
