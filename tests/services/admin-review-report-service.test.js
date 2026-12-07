import { describe, expect, it, vi } from "vitest";
import { ForbiddenError, ValidationError } from "../../src/lib/errors.js";
import { createAdminReviewReportService } from "../../src/services/admin-review-report-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const REPORT_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";
const REVIEW_ID = "review-1";
const NOW = "2026-12-07T15:00:00.000Z";
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const CONTEXT = Object.freeze({
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

function buildAdminView(overrides = {}) {
    return {
        id: REPORT_ID,
        reviewId: REVIEW_ID,
        reason: "Conteúdo ofensivo.",
        status: "PENDING",
        reviewedByUserId: null,
        createdAt: new Date("2026-12-01T12:00:00Z"),
        reviewedAt: null,
        reportedBy: { id: "manager-1", name: "Gestor Mar" },
        review: {
            id: REVIEW_ID,
            overallScore: 1,
            comment: "Péssimo.",
            isHidden: false,
            createdAt: new Date("2026-11-30T12:00:00Z"),
            reservationRoom: {
                room: {
                    unit: { hotel: { id: "hotel-1", name: "Hotel Mar" } },
                },
            },
        },
        ...overrides,
    };
}

function buildPresented(overrides = {}) {
    return {
        id: REPORT_ID,
        reviewId: REVIEW_ID,
        reason: "Conteúdo ofensivo.",
        status: "PENDING",
        createdAt: new Date("2026-12-01T12:00:00Z"),
        reviewedAt: null,
        reviewedByUserId: null,
        reportedBy: { id: "manager-1", name: "Gestor Mar" },
        review: {
            id: REVIEW_ID,
            overallScore: 1,
            comment: "Péssimo.",
            isHidden: false,
            createdAt: new Date("2026-11-30T12:00:00Z"),
            hotel: { id: "hotel-1", name: "Hotel Mar" },
        },
        ...overrides,
    };
}

function createWorld({
    storedReport = {
        id: REPORT_ID,
        reviewId: REVIEW_ID,
        status: "PENDING",
        review: { isHidden: false },
    },
    wasResolved = true,
    resolvedView = buildAdminView(),
} = {}) {
    const reviewReportRepository = {
        listForAdmin: vi.fn().mockResolvedValue([buildAdminView()]),
        countForAdmin: vi.fn().mockResolvedValue(21),
        findById: vi.fn().mockResolvedValue(storedReport),
        resolveIfPending: vi.fn().mockResolvedValue(wasResolved),
        resolvePendingByReview: vi.fn().mockResolvedValue(2),
        findAdminViewById: vi.fn().mockResolvedValue(resolvedView),
    };
    const reviewRepository = {
        hide: vi.fn().mockResolvedValue({ id: REVIEW_ID }),
    };
    const reviewLockRepository = {
        lockReview: vi.fn().mockResolvedValue(undefined),
    };
    const auditLogger = { recordAdminAction: vi.fn().mockResolvedValue({}) };
    const transactionRunner = {
        run: vi.fn((work) => work(TRANSACTION_CLIENT)),
    };
    const clock = createFakeClock(NOW);
    const service = createAdminReviewReportService({
        reviewReportRepository,
        reviewRepository,
        reviewLockRepository,
        auditLogger,
        transactionRunner,
        clock: clock.now,
    });
    return {
        service,
        reviewReportRepository,
        reviewRepository,
        reviewLockRepository,
        auditLogger,
    };
}

const EXPECTED_RESOLUTION = (status) => ({
    status,
    reviewedByUserId: ADMIN.id,
    reviewedAt: new Date(NOW),
});

describe("adminReviewReportService.listReports", () => {
    it("lists the reports of a status with page metadata", async () => {
        const world = createWorld();

        const result = await world.service.listReports(ADMIN, {
            status: "ACCEPTED",
            page: 2,
            pageSize: 10,
        });

        expect(world.reviewReportRepository.listForAdmin).toHaveBeenCalledWith({
            status: "ACCEPTED",
            skip: 10,
            take: 10,
        });
        expect(world.reviewReportRepository.countForAdmin).toHaveBeenCalledWith(
            { status: "ACCEPTED" },
        );
        expect(result).toEqual({
            items: [buildPresented()],
            page: 2,
            pageSize: 10,
            total: 21,
        });
    });

    it("lists the pending reports by default", async () => {
        const world = createWorld();

        await world.service.listReports(ADMIN);

        expect(world.reviewReportRepository.listForAdmin).toHaveBeenCalledWith({
            status: "PENDING",
            skip: 0,
            take: 20,
        });
    });

    it("refuses a user that is not an administrator", async () => {
        const world = createWorld();

        await expect(world.service.listReports(MANAGER)).rejects.toBeInstanceOf(
            ForbiddenError,
        );
        expect(
            world.reviewReportRepository.listForAdmin,
        ).not.toHaveBeenCalled();
    });
});

describe("adminReviewReportService.acceptReport", () => {
    it("hides the review, accepts its pending reports and audits the action", async () => {
        const resolvedView = buildAdminView({
            status: "ACCEPTED",
            reviewedByUserId: ADMIN.id,
            reviewedAt: new Date(NOW),
        });
        resolvedView.review = { ...resolvedView.review, isHidden: true };
        const world = createWorld({ resolvedView });

        const result = await world.service.acceptReport(
            ADMIN,
            REPORT_ID,
            { reason: " Discurso de ódio. " },
            CONTEXT,
        );

        expect(world.reviewLockRepository.lockReview).toHaveBeenCalledWith(
            REVIEW_ID,
            TRANSACTION_CLIENT,
        );
        expect(
            world.reviewReportRepository.resolveIfPending,
        ).toHaveBeenCalledWith(
            REPORT_ID,
            EXPECTED_RESOLUTION("ACCEPTED"),
            TRANSACTION_CLIENT,
        );
        expect(
            world.reviewReportRepository.resolvePendingByReview,
        ).toHaveBeenCalledWith(
            REVIEW_ID,
            EXPECTED_RESOLUTION("ACCEPTED"),
            TRANSACTION_CLIENT,
        );
        expect(world.reviewRepository.hide).toHaveBeenCalledWith(
            REVIEW_ID,
            TRANSACTION_CLIENT,
        );
        expect(world.auditLogger.recordAdminAction).toHaveBeenCalledWith(
            {
                admin: ADMIN,
                action: "HIDE_REVIEW",
                entityType: "REVIEW_REPORT",
                entityId: REPORT_ID,
                beforeData: {
                    status: "PENDING",
                    reviewId: REVIEW_ID,
                    reviewIsHidden: false,
                },
                afterData: {
                    status: "ACCEPTED",
                    reviewId: REVIEW_ID,
                    reviewIsHidden: true,
                },
                reason: "Discurso de ódio.",
                context: CONTEXT,
            },
            TRANSACTION_CLIENT,
        );
        expect(result.report.status).toBe("ACCEPTED");
        expect(result.report.review.isHidden).toBe(true);
    });
});

describe("adminReviewReportService.rejectReport", () => {
    it("keeps the review visible and audits the rejection", async () => {
        const world = createWorld({
            resolvedView: buildAdminView({ status: "REJECTED" }),
        });

        const result = await world.service.rejectReport(
            ADMIN,
            REPORT_ID,
            { reason: "Crítica legítima." },
            CONTEXT,
        );

        expect(
            world.reviewReportRepository.resolveIfPending,
        ).toHaveBeenCalledWith(
            REPORT_ID,
            EXPECTED_RESOLUTION("REJECTED"),
            TRANSACTION_CLIENT,
        );
        expect(
            world.reviewReportRepository.resolvePendingByReview,
        ).not.toHaveBeenCalled();
        expect(world.reviewRepository.hide).not.toHaveBeenCalled();
        expect(world.auditLogger.recordAdminAction).toHaveBeenCalledWith(
            expect.objectContaining({
                action: "REJECT_REPORT",
                entityType: "REVIEW_REPORT",
                afterData: {
                    status: "REJECTED",
                    reviewId: REVIEW_ID,
                    reviewIsHidden: false,
                },
                reason: "Crítica legítima.",
            }),
            TRANSACTION_CLIENT,
        );
        expect(result.report.status).toBe("REJECTED");
    });
});

describe.each(["acceptReport", "rejectReport"])(
    "adminReviewReportService.%s guards",
    (method) => {
        it("returns 404 for an unknown report", async () => {
            const world = createWorld({ storedReport: null });

            await expect(
                world.service[method](
                    ADMIN,
                    REPORT_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({
                code: "REVIEW_REPORT_NOT_FOUND",
            });
            expect(
                world.reviewLockRepository.lockReview,
            ).not.toHaveBeenCalled();
        });

        it("returns 409 when the report is no longer pending", async () => {
            const world = createWorld({ wasResolved: false });

            await expect(
                world.service[method](
                    ADMIN,
                    REPORT_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({
                code: "REVIEW_REPORT_ALREADY_RESOLVED",
            });
            expect(world.reviewRepository.hide).not.toHaveBeenCalled();
            expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
        });

        it("requires a reason (RN108)", async () => {
            const world = createWorld();

            await expect(
                world.service[method](
                    ADMIN,
                    REPORT_ID,
                    { reason: "  " },
                    CONTEXT,
                ),
            ).rejects.toBeInstanceOf(ValidationError);
            expect(
                world.reviewReportRepository.findById,
            ).not.toHaveBeenCalled();
        });

        it("refuses a user that is not an administrator", async () => {
            const world = createWorld();

            await expect(
                world.service[method](
                    MANAGER,
                    REPORT_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toBeInstanceOf(ForbiddenError);
            expect(
                world.reviewReportRepository.findById,
            ).not.toHaveBeenCalled();
        });
    },
);
