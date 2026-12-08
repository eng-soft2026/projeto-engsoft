import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { ERROR_CODES } from "../../src/lib/errors.js";
import {
    createPublicReviewService,
    formatAuthorName,
    presentCriteriaAverages,
    presentPublicReview,
} from "../../src/services/public-review-service.js";

const HOTEL_ID = "hotel-1";
const AUTHOR = { id: "customer-1", role: "CUSTOMER" };
const OTHER_CUSTOMER = { id: "customer-2", role: "CUSTOMER" };
const CREATED_AT = new Date("2027-03-20T12:00:00.000Z");
const COMMENTED_AT = new Date("2027-03-21T12:00:00.000Z");
const REPLIED_AT = new Date("2027-03-22T12:00:00.000Z");
const PAGE = { page: 2, pageSize: 5 };

function buildMedia(overrides = {}) {
    return {
        id: "media-1",
        reviewId: "review-1",
        type: "IMAGE",
        url: "https://res.cloudinary.com/demo/image/upload/a.jpg",
        format: "jpg",
        bytes: 2048,
        width: 800,
        height: 600,
        durationSeconds: null,
        createdAt: CREATED_AT,
        ...overrides,
    };
}

function buildStoredReview(overrides = {}) {
    return {
        id: "review-1",
        reservationRoomId: "reservation-room-1",
        userId: AUTHOR.id,
        overallScore: 4,
        comment: "Quarto limpo e equipe atenciosa.",
        createdAt: CREATED_AT,
        scores: [
            { criterion: "CLEANLINESS", score: 5 },
            { criterion: "COMFORT", score: 4 },
            { criterion: "LOCATION", score: 4 },
            { criterion: "SERVICE", score: 5 },
            { criterion: "VALUE_FOR_MONEY", score: 3 },
        ],
        user: { name: "  Ana Maria Souza " },
        reservationRoom: {
            roomTypeNameSnapshot: "Standard",
            reservation: { checkOut: new Date("2027-03-15T00:00:00.000Z") },
        },
        media: [buildMedia()],
        comments: [
            {
                id: "comment-1",
                type: "AUTHOR_COMMENT",
                content: "Voltei e continuou ótimo.",
                createdAt: COMMENTED_AT,
                media: [
                    buildMedia({
                        id: "media-2",
                        type: "VIDEO",
                        format: "mp4",
                        durationSeconds: new Decimal("9.5"),
                        createdAt: COMMENTED_AT,
                    }),
                ],
            },
            {
                id: "reply-1",
                type: "MANAGER_REPLY",
                content: "Obrigado pela visita!",
                createdAt: REPLIED_AT,
                media: [],
            },
        ],
        ...overrides,
    };
}

function createWorld({
    hotel = { id: HOTEL_ID },
    reviews = [buildStoredReview()],
    total = 6,
} = {}) {
    const publicCatalogRepository = {
        findPublishedHotelId: vi.fn().mockResolvedValue(hotel),
    };
    const reviewRepository = {
        listVisibleByHotel: vi.fn().mockResolvedValue(reviews),
        countVisibleByHotel: vi.fn().mockResolvedValue(total),
        summarizeByHotel: vi.fn().mockResolvedValue({
            _avg: { overallScore: 4.25 },
            _count: { _all: total },
        }),
        averageScoresByHotel: vi.fn().mockResolvedValue([
            { criterion: "CLEANLINESS", _avg: { score: 4.94 } },
            { criterion: "LOCATION", _avg: { score: 5 } },
        ]),
    };
    const service = createPublicReviewService({
        publicCatalogRepository,
        reviewRepository,
    });
    return { service, publicCatalogRepository, reviewRepository };
}

describe("formatAuthorName", () => {
    it("shows the first name and the initial of the last name", () => {
        expect(formatAuthorName("  Ana Maria Souza ")).toBe("Ana S.");
        expect(formatAuthorName("rafael tavares")).toBe("rafael T.");
        expect(formatAuthorName("Bruno")).toBe("Bruno");
    });
});

describe("presentCriteriaAverages", () => {
    it("rounds each criterion average and leaves the missing ones null", () => {
        expect(
            presentCriteriaAverages([
                { criterion: "CLEANLINESS", _avg: { score: 4.94 } },
                { criterion: "SERVICE", _avg: { score: null } },
            ]),
        ).toEqual({
            cleanliness: 4.9,
            location: null,
            service: null,
            comfort: null,
            valueForMoney: null,
        });
    });
});

describe("presentPublicReview", () => {
    it("shows scores, author name, stay date, media, author comments and the manager reply", () => {
        expect(presentPublicReview(buildStoredReview())).toEqual({
            id: "review-1",
            overallScore: 4,
            scores: {
                cleanliness: 5,
                comfort: 4,
                location: 4,
                service: 5,
                valueForMoney: 3,
            },
            comment: "Quarto limpo e equipe atenciosa.",
            createdAt: CREATED_AT.toISOString(),
            authorName: "Ana S.",
            roomTypeName: "Standard",
            stayCheckOut: "2027-03-15",
            isOwn: false,
            media: [
                expect.objectContaining({
                    id: "media-1",
                    type: "IMAGE",
                    durationSeconds: null,
                    createdAt: CREATED_AT.toISOString(),
                }),
            ],
            reply: {
                content: "Obrigado pela visita!",
                createdAt: REPLIED_AT.toISOString(),
            },
            authorComments: [
                {
                    id: "comment-1",
                    content: "Voltei e continuou ótimo.",
                    createdAt: COMMENTED_AT.toISOString(),
                    media: [
                        expect.objectContaining({
                            id: "media-2",
                            type: "VIDEO",
                            durationSeconds: "9.50",
                        }),
                    ],
                },
            ],
        });
    });

    it("never exposes the author id, the full name or the Cloudinary public id", () => {
        const presented = presentPublicReview(buildStoredReview(), AUTHOR);
        const serialized = JSON.stringify(presented);

        expect(presented).not.toHaveProperty("userId");
        expect(presented).not.toHaveProperty("reservationRoomId");
        expect(serialized).not.toContain("Souza");
        expect(serialized).not.toContain("cloudinaryPublicId");
        expect(serialized).not.toContain(AUTHOR.id);
    });

    it("marks the review as own only for its author", () => {
        expect(presentPublicReview(buildStoredReview(), AUTHOR).isOwn).toBe(
            true,
        );
        expect(
            presentPublicReview(buildStoredReview(), OTHER_CUSTOMER).isOwn,
        ).toBe(false);
        expect(presentPublicReview(buildStoredReview(), null).isOwn).toBe(
            false,
        );
    });

    it("answers a null reply when the manager has not replied", () => {
        const review = buildStoredReview({ comments: [] });

        expect(presentPublicReview(review)).toMatchObject({
            reply: null,
            authorComments: [],
        });
    });
});

describe("PublicReviewService.listHotelReviews", () => {
    it("lists a page of visible reviews of a published hotel", async () => {
        const { service, reviewRepository } = createWorld();

        const result = await service.listHotelReviews(HOTEL_ID, PAGE, AUTHOR);

        expect(reviewRepository.listVisibleByHotel).toHaveBeenCalledWith(
            HOTEL_ID,
            { skip: 5, take: 5 },
        );
        expect(reviewRepository.countVisibleByHotel).toHaveBeenCalledWith(
            HOTEL_ID,
        );
        expect(result).toMatchObject({
            page: 2,
            pageSize: 5,
            total: 6,
            items: [{ id: "review-1", isOwn: true }],
            summary: {
                average: 4.3,
                count: 6,
                criteria: { cleanliness: 4.9, location: 5, service: null },
            },
        });
        expect(reviewRepository.averageScoresByHotel).toHaveBeenCalledWith(
            HOTEL_ID,
        );
    });

    it("answers 404 HOTEL_NOT_FOUND when the hotel is not published", async () => {
        const { service, reviewRepository } = createWorld({ hotel: null });

        await expect(
            service.listHotelReviews(HOTEL_ID, PAGE, null),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
        expect(reviewRepository.listVisibleByHotel).not.toHaveBeenCalled();
    });
});
