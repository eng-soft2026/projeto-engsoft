import { getPrisma } from "../lib/prisma.js";

export const REVIEW_REPORT_FIELDS = Object.freeze({
    id: true,
    reviewId: true,
    reportedByUserId: true,
    reason: true,
    status: true,
    createdAt: true,
});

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
    });
}

export const reviewReportRepository = createReviewReportRepository();
