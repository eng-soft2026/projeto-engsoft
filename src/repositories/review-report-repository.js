import { REVIEW_REPORT_STATUSES } from "../constants/review.js";
import { getPrisma } from "../lib/prisma.js";

export const REVIEW_REPORT_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    reportedByUserId: true,
    reason: true,
    status: true,
    createdAt: true,
});

export const ADMIN_REVIEW_REPORT_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    reason: true,
    status: true,
    reviewedByUserId: true,
    createdAt: true,
    reviewedAt: true,
    reportedBy: { select: { id: true, name: true } },
    review: {
        select: {
            id: true,
            overallScore: true,
            comment: true,
            isHidden: true,
            createdAt: true,
            reservationRoom: {
                select: {
                    room: {
                        select: {
                            unit: {
                                select: {
                                    hotel: { select: { id: true, name: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
});

const ADMIN_REVIEW_REPORT_ORDER = Object.freeze([
    { createdAt: "asc" },
    { id: "asc" },
]);

function buildResolution({ status, reviewedByUserId, reviewedAt }) {
    return { status, reviewedByUserId, reviewedAt };
}

export function createReviewReportRepository(getClient = getPrisma) {
    return Object.freeze({
        async hasReportBy(reviewId, reportedByUserId, client = getClient()) {
            const report = await client.reviewReport.findFirst({
                where: { reviewId, reportedByUserId },
                select: { id: true },
            });
            return report !== null;
        },

        create({ reviewId, reportedByUserId, reason }, client = getClient()) {
            return client.reviewReport.create({
                data: { reviewId, reportedByUserId, reason },
                select: REVIEW_REPORT_FIELDS,
            });
        },

        listForAdmin({ status, skip, take } = {}, client = getClient()) {
            return client.reviewReport.findMany({
                where: { status },
                select: ADMIN_REVIEW_REPORT_FIELDS,
                orderBy: [...ADMIN_REVIEW_REPORT_ORDER],
                ...(skip !== undefined && { skip }),
                ...(take !== undefined && { take }),
            });
        },

        countForAdmin({ status } = {}, client = getClient()) {
            return client.reviewReport.count({ where: { status } });
        },

        findAdminViewById(id, client = getClient()) {
            return client.reviewReport.findUnique({
                where: { id },
                select: ADMIN_REVIEW_REPORT_FIELDS,
            });
        },

        findById(id, client = getClient()) {
            return client.reviewReport.findUnique({
                where: { id },
                select: {
                    id: true,
                    reviewId: true,
                    status: true,
                    review: { select: { isHidden: true } },
                },
            });
        },

        async resolveIfPending(id, resolution, client = getClient()) {
            const result = await client.reviewReport.updateMany({
                where: { id, status: REVIEW_REPORT_STATUSES.PENDING },
                data: buildResolution(resolution),
            });
            return result.count === 1;
        },

        async resolvePendingByReview(
            reviewId,
            resolution,
            client = getClient(),
        ) {
            const result = await client.reviewReport.updateMany({
                where: { reviewId, status: REVIEW_REPORT_STATUSES.PENDING },
                data: buildResolution(resolution),
            });
            return result.count;
        },
    });
}

export const reviewReportRepository = createReviewReportRepository();
