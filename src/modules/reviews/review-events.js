export const REVIEW_EVENT_TYPES = Object.freeze({
    REPLIED: "REVIEW_REPLIED",
});

export function buildReviewRepliedEvent({
    reviewId,
    replyId,
    hotelId,
    reviewAuthorUserId,
    managerUserId,
    occurredAt = new Date(),
}) {
    return Object.freeze({
        type: REVIEW_EVENT_TYPES.REPLIED,
        reviewId,
        replyId,
        hotelId,
        reviewAuthorUserId,
        managerUserId,
        occurredAt,
    });
}

export const noopReviewEventPublisher = Object.freeze({
    async publish() {},
});
