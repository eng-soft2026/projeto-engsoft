import { getPrisma } from "../lib/prisma.js";

export const VISIBLE_REVIEW_WHERE = Object.freeze({ isHidden: false });

const REVIEWABLE_ROOM_FIELDS = Object.freeze({
    id: true,
    status: true,
    reservation: { select: { userId: true } },
    review: { select: { id: true } },
});

export const REVIEW_FIELDS = Object.freeze({
    id: true,
    reservationRoomId: true,
    userId: true,
    overallScore: true,
    comment: true,
    createdAt: true,
    scores: {
        select: { criterion: true, score: true },
        orderBy: { criterion: "asc" },
    },
});

export function createReviewRepository(getClient = getPrisma) {
    return Object.freeze({
        findReservationRoomForReview(id, client = getClient()) {
            return client.reservationRoom.findUnique({
                where: { id },
                select: REVIEWABLE_ROOM_FIELDS,
            });
        },

        create(
            { reservationRoomId, userId, overallScore, comment, scores },
            client = getClient(),
        ) {
            return client.review.create({
                data: {
                    reservationRoomId,
                    userId,
                    overallScore,
                    comment,
                    scores: { create: scores },
                },
                select: REVIEW_FIELDS,
            });
        },

        hide(id, client = getClient()) {
            return client.review.update({
                where: { id },
                data: { isHidden: true },
                select: { id: true },
            });
        },

        summarizeByHotel(hotelId, client = getClient()) {
            return client.review.aggregate({
                where: {
                    ...VISIBLE_REVIEW_WHERE,
                    reservationRoom: { room: { unit: { hotelId } } },
                },
                _avg: { overallScore: true },
                _count: { _all: true },
            });
        },

        listScoresByUnits(unitIds, client = getClient()) {
            return client.review.findMany({
                where: {
                    ...VISIBLE_REVIEW_WHERE,
                    reservationRoom: { room: { unitId: { in: unitIds } } },
                },
                select: {
                    overallScore: true,
                    reservationRoom: {
                        select: { room: { select: { unitId: true } } },
                    },
                },
            });
        },
    });
}

export const reviewRepository = createReviewRepository();
