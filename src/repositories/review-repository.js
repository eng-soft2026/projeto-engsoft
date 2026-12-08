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

const PUBLIC_REVIEW_MEDIA_FIELDS = Object.freeze({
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

const ORDER_BY_CREATION = Object.freeze([{ createdAt: "asc" }, { id: "asc" }]);

export const PUBLIC_REVIEW_FIELDS = Object.freeze({
    ...REVIEW_FIELDS,
    user: { select: { name: true } },
    reservationRoom: {
        select: {
            roomTypeNameSnapshot: true,
            reservation: { select: { checkOut: true } },
        },
    },
    media: {
        where: { reviewCommentId: null },
        select: PUBLIC_REVIEW_MEDIA_FIELDS,
        orderBy: ORDER_BY_CREATION,
    },
    comments: {
        select: {
            id: true,
            type: true,
            content: true,
            createdAt: true,
            media: {
                select: PUBLIC_REVIEW_MEDIA_FIELDS,
                orderBy: ORDER_BY_CREATION,
            },
        },
        orderBy: ORDER_BY_CREATION,
    },
});

function buildHotelReviewWhere(hotelId) {
    return { reservationRoom: { room: { unit: { hotelId } } } };
}

function buildVisibleHotelReviewWhere(hotelId) {
    return { ...VISIBLE_REVIEW_WHERE, ...buildHotelReviewWhere(hotelId) };
}

export function buildManagerReviewFields(managerId) {
    return {
        ...PUBLIC_REVIEW_FIELDS,
        isHidden: true,
        reports: {
            where: { reportedByUserId: managerId },
            select: { status: true, reason: true, createdAt: true },
            take: 1,
        },
    };
}

const NEWEST_FIRST = Object.freeze([{ createdAt: "desc" }, { id: "desc" }]);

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

        listVisibleByHotel(hotelId, { skip, take }, client = getClient()) {
            return client.review.findMany({
                where: buildVisibleHotelReviewWhere(hotelId),
                select: PUBLIC_REVIEW_FIELDS,
                orderBy: NEWEST_FIRST,
                skip,
                take,
            });
        },

        listByHotelForManager(
            hotelId,
            managerId,
            { skip, take },
            client = getClient(),
        ) {
            return client.review.findMany({
                where: buildHotelReviewWhere(hotelId),
                select: buildManagerReviewFields(managerId),
                orderBy: NEWEST_FIRST,
                skip,
                take,
            });
        },

        countByHotel(hotelId, client = getClient()) {
            return client.review.count({
                where: buildHotelReviewWhere(hotelId),
            });
        },

        countVisibleByHotel(hotelId, client = getClient()) {
            return client.review.count({
                where: buildVisibleHotelReviewWhere(hotelId),
            });
        },

        averageScoresByHotel(hotelId, client = getClient()) {
            return client.reviewScore.groupBy({
                by: ["criterion"],
                where: { review: buildVisibleHotelReviewWhere(hotelId) },
                _avg: { score: true },
            });
        },

        summarizeByHotel(hotelId, client = getClient()) {
            return client.review.aggregate({
                where: buildVisibleHotelReviewWhere(hotelId),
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
