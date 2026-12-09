import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import {
    createManagerReviewService,
    presentManagerReview,
} from "../../src/services/manager-review-service.js";

const HOTEL_ID = "hotel-1";
const OWNER = { id: "owner-1", role: "MANAGER" };
const ADDITIONAL_MANAGER = { id: "manager-2", role: "MANAGER" };
const OTHER_MANAGER = { id: "manager-3", role: "MANAGER" };
const HOTEL = Object.freeze({
    id: HOTEL_ID,
    ownerUserId: OWNER.id,
    managers: [{ userId: ADDITIONAL_MANAGER.id }],
});
const CREATED_AT = new Date("2027-03-20T12:00:00.000Z");
const REPORTED_AT = new Date("2027-03-25T12:00:00.000Z");
const PAGE = { page: 1, pageSize: 20 };

function buildStoredReview(overrides = {}) {
    return {
        id: "review-1",
        reservationRoomId: "reservation-room-1",
        userId: "customer-1",
        overallScore: 2,
        comment: "Barulho a noite toda.",
        createdAt: CREATED_AT,
        isHidden: false,
        scores: [{ criterion: "CLEANLINESS", score: 2 }],
        user: { name: "Ana Souza" },
        reservationRoom: {
            roomTypeNameSnapshot: "Standard",
            reservation: { checkOut: new Date("2027-03-15T00:00:00.000Z") },
        },
        media: [],
        comments: [],
        reports: [],
        ...overrides,
    };
}

function createWorld({ hotel = HOTEL, reviews = [buildStoredReview()] } = {}) {
    const hotelRepository = { findById: vi.fn().mockResolvedValue(hotel) };
    const reviewRepository = {
        listByHotelForManager: vi.fn().mockResolvedValue(reviews),
        countByHotel: vi.fn().mockResolvedValue(reviews.length),
    };
    const service = createManagerReviewService({
        hotelRepository,
        reviewRepository,
    });
    return { service, hotelRepository, reviewRepository };
}

describe("presentManagerReview", () => {
    it("adds the hidden flag and the manager's own report", () => {
        const review = buildStoredReview({
            isHidden: true,
            reports: [
                {
                    status: "ACCEPTED",
                    reason: "Ofensiva.",
                    createdAt: REPORTED_AT,
                },
            ],
        });

        expect(presentManagerReview(review)).toMatchObject({
            id: "review-1",
            authorName: "Ana S.",
            stayCheckOut: "2027-03-15",
            reply: null,
            isHidden: true,
            myReport: {
                status: "ACCEPTED",
                reason: "Ofensiva.",
                createdAt: REPORTED_AT.toISOString(),
            },
        });
    });

    it("answers a null report and never exposes isOwn or the author id", () => {
        const presented = presentManagerReview(buildStoredReview());

        expect(presented.myReport).toBeNull();
        expect(presented).not.toHaveProperty("isOwn");
        expect(presented).not.toHaveProperty("userId");
        expect(JSON.stringify(presented)).not.toContain("customer-1");
    });
});

describe("ManagerReviewService.listHotelReviews", () => {
    it.each([
        ["the owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
    ])("lists every review of the hotel to %s", async (_label, manager) => {
        const { service, reviewRepository } = createWorld();

        const result = await service.listHotelReviews(manager, HOTEL_ID, PAGE);

        expect(reviewRepository.listByHotelForManager).toHaveBeenCalledWith(
            HOTEL_ID,
            manager.id,
            { skip: 0, take: 20 },
        );
        expect(result).toMatchObject({
            page: 1,
            pageSize: 20,
            total: 1,
            items: [{ id: "review-1", isHidden: false, myReport: null }],
        });
    });

    it("answers 404 HOTEL_NOT_FOUND to a manager of another hotel", async () => {
        const { service, reviewRepository } = createWorld();

        await expect(
            service.listHotelReviews(OTHER_MANAGER, HOTEL_ID, PAGE),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
        expect(reviewRepository.listByHotelForManager).not.toHaveBeenCalled();
    });

    it("answers 404 HOTEL_NOT_FOUND when the hotel does not exist", async () => {
        const { service } = createWorld({ hotel: null });

        await expect(
            service.listHotelReviews(OWNER, HOTEL_ID, PAGE),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
    });
});
