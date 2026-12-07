import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../constants/audit.js";
import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { REVIEW_REPORT_STATUSES } from "../constants/review.js";
import { USER_ROLES } from "../constants/user-roles.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
} from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    auditLogger as defaultAuditLogger,
    normalizeAuditReason,
} from "../modules/audit/audit-logger.js";
import { reviewReplyRepository as defaultReviewLockRepository } from "../repositories/review-reply-repository.js";
import { reviewReportRepository as defaultReviewReportRepository } from "../repositories/review-report-repository.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function createReportNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.REVIEW_REPORT_NOT_FOUND,
        "Denúncia não encontrada.",
    );
}

function createReportAlreadyResolvedError() {
    return new ConflictError(
        ERROR_CODES.REVIEW_REPORT_ALREADY_RESOLVED,
        "Esta denúncia já foi resolvida.",
    );
}

export function presentAdminReviewReport(report) {
    const { review } = report;
    return {
        id: report.id,
        reviewId: report.reviewId,
        reason: report.reason,
        status: report.status,
        createdAt: report.createdAt,
        reviewedAt: report.reviewedAt,
        reviewedByUserId: report.reviewedByUserId,
        reportedBy: { id: report.reportedBy.id, name: report.reportedBy.name },
        review: {
            id: review.id,
            overallScore: review.overallScore,
            comment: review.comment,
            isHidden: review.isHidden,
            createdAt: review.createdAt,
            hotel: review.reservationRoom.room.unit.hotel,
        },
    };
}

export function createAdminReviewReportService({
    reviewReportRepository = defaultReviewReportRepository,
    reviewRepository = defaultReviewRepository,
    reviewLockRepository = defaultReviewLockRepository,
    auditLogger = defaultAuditLogger,
    transactionRunner = defaultTransactionRunner,
    clock = () => new Date(),
} = {}) {
    async function listReports(
        admin,
        {
            status = REVIEW_REPORT_STATUSES.PENDING,
            page = 1,
            pageSize = DEFAULT_PAGE_SIZE,
        } = {},
    ) {
        assertAdmin(admin);
        const skipTake = getSkipTake({ page, pageSize });
        const [reports, total] = await Promise.all([
            reviewReportRepository.listForAdmin({ status, ...skipTake }),
            reviewReportRepository.countForAdmin({ status }),
        ]);
        return {
            items: reports.map(presentAdminReviewReport),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    async function hideReview(report, resolution, client) {
        await reviewReportRepository.resolvePendingByReview(
            report.reviewId,
            resolution,
            client,
        );
        await reviewRepository.hide(report.reviewId, client);
    }

    async function resolveReport({
        admin,
        reportId,
        decision,
        reason,
        context,
    }) {
        assertAdmin(admin);
        const normalizedReason = normalizeAuditReason(reason);
        const isAccepted = decision === REVIEW_REPORT_STATUSES.ACCEPTED;

        return transactionRunner.run(async (client) => {
            const report = await reviewReportRepository.findById(
                reportId,
                client,
            );
            if (!report) {
                throw createReportNotFoundError();
            }
            await reviewLockRepository.lockReview(report.reviewId, client);

            const resolution = {
                status: decision,
                reviewedByUserId: admin.id,
                reviewedAt: clock(),
            };
            const wasResolved = await reviewReportRepository.resolveIfPending(
                reportId,
                resolution,
                client,
            );
            if (!wasResolved) {
                throw createReportAlreadyResolvedError();
            }
            if (isAccepted) {
                await hideReview(report, resolution, client);
            }

            await auditLogger.recordAdminAction(
                {
                    admin,
                    action: isAccepted
                        ? AUDIT_ACTIONS.HIDE_REVIEW
                        : AUDIT_ACTIONS.REJECT_REPORT,
                    entityType: AUDIT_ENTITY_TYPES.REVIEW_REPORT,
                    entityId: reportId,
                    beforeData: {
                        status: REVIEW_REPORT_STATUSES.PENDING,
                        reviewId: report.reviewId,
                        reviewIsHidden: report.review.isHidden,
                    },
                    afterData: {
                        status: decision,
                        reviewId: report.reviewId,
                        reviewIsHidden: isAccepted || report.review.isHidden,
                    },
                    reason: normalizedReason,
                    context,
                },
                client,
            );

            const resolved = await reviewReportRepository.findAdminViewById(
                reportId,
                client,
            );
            return { report: presentAdminReviewReport(resolved) };
        });
    }

    function acceptReport(admin, reportId, { reason }, context) {
        return resolveReport({
            admin,
            reportId,
            decision: REVIEW_REPORT_STATUSES.ACCEPTED,
            reason,
            context,
        });
    }

    function rejectReport(admin, reportId, { reason }, context) {
        return resolveReport({
            admin,
            reportId,
            decision: REVIEW_REPORT_STATUSES.REJECTED,
            reason,
            context,
        });
    }

    return Object.freeze({ listReports, acceptReport, rejectReport });
}

export const adminReviewReportService = createAdminReviewReportService();
