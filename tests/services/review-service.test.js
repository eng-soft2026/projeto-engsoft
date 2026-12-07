import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import {
    createReviewService,
    presentReview,
    toReviewScoreRows,
} from "../../src/services/review-service.js";
import { buildReviewInput } from "../helpers/factories/review-factory.js";

const CUSTOMER = { id: "customer-1", role: "CUSTOMER" };
const CREATED_AT = new Date("2027-03-20T12:00:00.000Z");

function buildReservationRoom(overrides = {}) {
    return {
        id: "reservation-room-1",
        status: "COMPLETED",
        reservation: { userId: CUSTOMER.id },
        review: null,
        ...overrides,
    };
}

function buildStoredReview(data) {
    return {
        id: "review-1",
        reservationRoomId: data.reservationRoomId,
        userId: data.userId,
        overallScore: data.overallScore,
        comment: data.comment,
        createdAt: CREATED_AT,
        scores: data.scores,
    };
}

function createWorld({ reservationRoom = buildReservationRoom() } = {}) {
    const reviewRepository = {
        findReservationRoomForReview: vi
            .fn()
            .mockResolvedValue(reservationRoom),
        create: vi.fn(async (data) => buildStoredReview(data)),
    };
    const service = createReviewService({ reviewRepository });
    return { service, reviewRepository };
}

function buildInput() {
    return buildReviewInput({ reservationRoomId: "reservation-room-1" });
}

describe("toReviewScoreRows", () => {
    it("maps every criterion field to its enum row", () => {
        expect(toReviewScoreRows(buildInput().scores)).toEqual([
            { criterion: "CLEANLINESS", score: 5 },
            { criterion: "LOCATION", score: 4 },
            { criterion: "SERVICE", score: 5 },
            { criterion: "COMFORT", score: 4 },
            { criterion: "VALUE_FOR_MONEY", score: 3 },
        ]);
    });
});

describe("presentReview", () => {
    it("returns the scores keyed by criterion field", () => {
        const review = presentReview({
            id: "review-1",
            reservationRoomId: "reservation-room-1",
            userId: CUSTOMER.id,
            overallScore: 4,
            comment: "Bom.",
            createdAt: CREATED_AT,
            scores: [
                { criterion: "VALUE_FOR_MONEY", score: 2 },
                { criterion: "CLEANLINESS", score: 5 },
            ],
        });

        expect(review.scores).toEqual({ valueForMoney: 2, cleanliness: 5 });
        expect(review).not.toHaveProperty("isHidden");
    });
});

describe("reviewService.createReview", () => {
    it("stores the review of a completed stay with its five scores (RF071-073)", async () => {
        const { service, reviewRepository } = createWorld();
        const input = buildInput();

        const result = await service.createReview(CUSTOMER, input);

        expect(
            reviewRepository.findReservationRoomForReview,
        ).toHaveBeenCalledWith("reservation-room-1");
        expect(reviewRepository.create).toHaveBeenCalledWith({
            reservationRoomId: "reservation-room-1",
            userId: CUSTOMER.id,
            overallScore: 5,
            comment: input.comment,
            scores: toReviewScoreRows(input.scores),
        });
        expect(result).toEqual({
            review: {
                id: "review-1",
                reservationRoomId: "reservation-room-1",
                userId: CUSTOMER.id,
                overallScore: 5,
                scores: input.scores,
                comment: input.comment,
                createdAt: CREATED_AT,
            },
        });
    });

    it("answers 404 when the reservation room does not exist", async () => {
        const { service, reviewRepository } = createWorld({
            reservationRoom: null,
        });

        await expect(
            service.createReview(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
            name: "NotFoundError",
        });
        expect(reviewRepository.create).not.toHaveBeenCalled();
    });

    it("answers 404 when the reservation belongs to another customer", async () => {
        const { service, reviewRepository } = createWorld({
            reservationRoom: buildReservationRoom({
                reservation: { userId: "someone-else" },
            }),
        });

        await expect(
            service.createReview(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
        });
        expect(reviewRepository.create).not.toHaveBeenCalled();
    });

    it.each(["PENDING_PAYMENT", "CONFIRMED", "CANCELLED", "NO_SHOW"])(
        "answers 409 REVIEW_NOT_ALLOWED for a %s stay (RN079)",
        async (status) => {
            const { service, reviewRepository } = createWorld({
                reservationRoom: buildReservationRoom({ status }),
            });

            await expect(
                service.createReview(CUSTOMER, buildInput()),
            ).rejects.toMatchObject({
                code: ERROR_CODES.REVIEW_NOT_ALLOWED,
                name: "ConflictError",
            });
            expect(reviewRepository.create).not.toHaveBeenCalled();
        },
    );

    it("answers 409 REVIEW_ALREADY_EXISTS and keeps the original review (RN054)", async () => {
        const { service, reviewRepository } = createWorld({
            reservationRoom: buildReservationRoom({
                review: { id: "review-1" },
            }),
        });

        await expect(
            service.createReview(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({
            code: ERROR_CODES.REVIEW_ALREADY_EXISTS,
            name: "ConflictError",
        });
        expect(reviewRepository.create).not.toHaveBeenCalled();
    });

    it("translates a concurrent duplicate (P2002) into REVIEW_ALREADY_EXISTS", async () => {
        const { service, reviewRepository } = createWorld();
        reviewRepository.create.mockRejectedValue(
            Object.assign(new Error("Unique constraint"), { code: "P2002" }),
        );

        await expect(
            service.createReview(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_ALREADY_EXISTS });
    });

    it("rethrows unexpected repository errors", async () => {
        const { service, reviewRepository } = createWorld();
        const failure = new Error("connection lost");
        reviewRepository.create.mockRejectedValue(failure);

        await expect(service.createReview(CUSTOMER, buildInput())).rejects.toBe(
            failure,
        );
    });

    it("exposes no update operation", () => {
        const { service } = createWorld();

        expect(Object.keys(service)).toEqual(["createReview"]);
    });
});
