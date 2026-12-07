import { describe, expect, it, vi } from "vitest";
import { createReviewReportService } from "../../src/services/review-report-service.js";
import { buildReviewReportInput } from "../helpers/factories/review-factory.js";

const REVIEW_ID = "2a4e9e21-5d0b-4c6a-8b7d-7a1c9f333f1c";
const HOTEL_ID = "8b7d3f1c-2a4e-4c6a-9e21-5d0b7a1c9f33";
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const CREATED_AT = new Date("2026-12-07T12:00:00.000Z");

const OWNER = Object.freeze({ id: "manager-owner", role: "MANAGER" });
const ADDITIONAL_MANAGER = Object.freeze({
    id: "manager-additional",
    role: "MANAGER",
});
const OTHER_MANAGER = Object.freeze({ id: "manager-other", role: "MANAGER" });

function createWorld({ hasReport = false } = {}) {
    const calls = [];
    const reviewHotelRepository = {
        findReviewHotel: vi.fn(async (id) =>
            id === REVIEW_ID
                ? {
                      id,
                      userId: "customer-1",
                      hotel: {
                          id: HOTEL_ID,
                          ownerUserId: OWNER.id,
                          managers: [{ userId: ADDITIONAL_MANAGER.id }],
                      },
                  }
                : null,
        ),
        lockReview: vi.fn(async () => calls.push("lock")),
    };
    const reviewReportRepository = {
        hasReportBy: vi.fn(async () => {
            calls.push("check");
            return hasReport;
        }),
        create: vi.fn(async (data) => {
            calls.push("create");
            return {
                id: "report-1",
                reviewId: data.reviewId,
                reportedByUserId: data.reportedByUserId,
                reason: data.reason,
                status: "PENDING",
                createdAt: CREATED_AT,
            };
        }),
    };
    const transactionRunner = {
        run: vi.fn(async (work) => {
            const result = await work(TRANSACTION_CLIENT);
            calls.push("commit");
            return result;
        }),
    };
    const service = createReviewReportService({
        reviewHotelRepository,
        reviewReportRepository,
        transactionRunner,
    });
    return { service, calls, reviewHotelRepository, reviewReportRepository };
}

describe("reviewReportService.reportReview", () => {
    it.each([
        ["the hotel owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
    ])("records a pending report by %s (RN057)", async (_, manager) => {
        const world = createWorld();

        const result = await world.service.reportReview(
            manager,
            REVIEW_ID,
            buildReviewReportInput({ reason: "Conteúdo ofensivo." }),
        );

        expect(result).toEqual({
            report: {
                id: "report-1",
                reviewId: REVIEW_ID,
                reportedByUserId: manager.id,
                reason: "Conteúdo ofensivo.",
                status: "PENDING",
                createdAt: CREATED_AT,
            },
        });
        expect(world.reviewReportRepository.create).toHaveBeenCalledWith(
            {
                reviewId: REVIEW_ID,
                reportedByUserId: manager.id,
                reason: "Conteúdo ofensivo.",
            },
            TRANSACTION_CLIENT,
        );
    });

    it("checks for an existing report of the manager under the review lock", async () => {
        const world = createWorld();

        await world.service.reportReview(
            OWNER,
            REVIEW_ID,
            buildReviewReportInput(),
        );

        expect(world.calls).toEqual(["lock", "check", "create", "commit"]);
        expect(world.reviewHotelRepository.lockReview).toHaveBeenCalledWith(
            REVIEW_ID,
            TRANSACTION_CLIENT,
        );
        expect(world.reviewReportRepository.hasReportBy).toHaveBeenCalledWith(
            REVIEW_ID,
            OWNER.id,
            TRANSACTION_CLIENT,
        );
    });

    it("refuses a duplicate report with 409 REVIEW_REPORT_ALREADY_EXISTS", async () => {
        const world = createWorld({ hasReport: true });

        await expect(
            world.service.reportReview(
                OWNER,
                REVIEW_ID,
                buildReviewReportInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_REPORT_ALREADY_EXISTS" });
        expect(world.reviewReportRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND to a manager of another hotel", async () => {
        const world = createWorld();

        await expect(
            world.service.reportReview(
                OTHER_MANAGER,
                REVIEW_ID,
                buildReviewReportInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
        expect(world.reviewReportRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND for an unknown review", async () => {
        const world = createWorld();

        await expect(
            world.service.reportReview(
                OWNER,
                "00000000-0000-4000-8000-000000000000",
                buildReviewReportInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
    });
});
