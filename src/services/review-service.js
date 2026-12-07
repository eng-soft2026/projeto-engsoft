import { RESERVATION_ROOM_STATUSES } from "../constants/reservation-statuses.js";
import { REVIEW_CRITERION_FIELDS } from "../constants/review.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";

const CRITERION_FIELDS_BY_CRITERION = Object.freeze(
    Object.fromEntries(
        Object.entries(REVIEW_CRITERION_FIELDS).map(([field, criterion]) => [
            criterion,
            field,
        ]),
    ),
);

function createReservationRoomNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
        "Quarto da reserva não encontrado.",
    );
}

function createReviewNotAllowedError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_NOT_ALLOWED,
        "Só é possível avaliar uma estadia concluída.",
    );
}

function createReviewAlreadyExistsError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_ALREADY_EXISTS,
        "Esta estadia já foi avaliada.",
    );
}

export function toReviewScoreRows(scores) {
    return Object.entries(REVIEW_CRITERION_FIELDS).map(
        ([field, criterion]) => ({ criterion, score: scores[field] }),
    );
}

export function presentReview(review) {
    const scores = Object.fromEntries(
        review.scores.map(({ criterion, score }) => [
            CRITERION_FIELDS_BY_CRITERION[criterion],
            score,
        ]),
    );
    return {
        id: review.id,
        reservationRoomId: review.reservationRoomId,
        userId: review.userId,
        overallScore: review.overallScore,
        scores,
        comment: review.comment,
        createdAt: review.createdAt,
    };
}

export function createReviewService({
    reviewRepository = defaultReviewRepository,
} = {}) {
    async function loadReviewableRoom(user, reservationRoomId) {
        const reservationRoom =
            await reviewRepository.findReservationRoomForReview(
                reservationRoomId,
            );
        if (
            !reservationRoom ||
            reservationRoom.reservation.userId !== user.id
        ) {
            throw createReservationRoomNotFoundError();
        }
        if (reservationRoom.review) {
            throw createReviewAlreadyExistsError();
        }
        if (reservationRoom.status !== RESERVATION_ROOM_STATUSES.COMPLETED) {
            throw createReviewNotAllowedError();
        }
        return reservationRoom;
    }

    async function insertReview(data) {
        try {
            return await reviewRepository.create(data);
        } catch (error) {
            if (isUniqueConstraintViolation(error)) {
                throw createReviewAlreadyExistsError();
            }
            throw error;
        }
    }

    async function createReview(user, input) {
        await loadReviewableRoom(user, input.reservationRoomId);
        const review = await insertReview({
            reservationRoomId: input.reservationRoomId,
            userId: user.id,
            overallScore: input.overallScore,
            comment: input.comment,
            scores: toReviewScoreRows(input.scores),
        });
        return { review: presentReview(review) };
    }

    return Object.freeze({ createReview });
}

export const reviewService = createReviewService();
