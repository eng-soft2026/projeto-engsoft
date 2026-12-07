import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { canManageHotel } from "../modules/hotels/hotel-access.js";
import { reviewReplyRepository as defaultReviewHotelRepository } from "../repositories/review-reply-repository.js";
import { reviewReportRepository as defaultReviewReportRepository } from "../repositories/review-report-repository.js";

function createReviewNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    );
}

function createReportAlreadyExistsError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_REPORT_ALREADY_EXISTS,
        "Você já denunciou esta avaliação.",
    );
}

export function presentReviewReport(report) {
    return {
        id: report.id,
        reviewId: report.reviewId,
        reportedByUserId: report.reportedByUserId,
        reason: report.reason,
        status: report.status,
        createdAt: report.createdAt,
    };
}

export function createReviewReportService({
    reviewHotelRepository = defaultReviewHotelRepository,
    reviewReportRepository = defaultReviewReportRepository,
    transactionRunner = defaultTransactionRunner,
} = {}) {
    async function assertManagesReview(manager, reviewId) {
        const review = await reviewHotelRepository.findReviewHotel(reviewId);
        if (!review || !canManageHotel(manager, review.hotel)) {
            throw createReviewNotFoundError();
        }
    }

    function writeReport(manager, reviewId, reason) {
        return transactionRunner.run(async (client) => {
            await reviewHotelRepository.lockReview(reviewId, client);
            const hasReport = await reviewReportRepository.hasReportBy(
                reviewId,
                manager.id,
                client,
            );
            if (hasReport) {
                throw createReportAlreadyExistsError();
            }
            return reviewReportRepository.create(
                { reviewId, reportedByUserId: manager.id, reason },
                client,
            );
        });
    }

    async function reportReview(manager, reviewId, { reason }) {
        await assertManagesReview(manager, reviewId);
        const report = await writeReport(manager, reviewId, reason);
        return { report: presentReviewReport(report) };
    }

    return Object.freeze({ reportReview });
}

export const reviewReportService = createReviewReportService();
