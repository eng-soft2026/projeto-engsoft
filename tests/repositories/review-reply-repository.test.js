import { describe, expect, it, vi } from "vitest";
import { createReviewReplyRepository } from "../../src/repositories/review-reply-repository.js";

const REPLY = Object.freeze({
    id: "reply-1",
    content: "Obrigado pela visita!",
    review: {
        id: "review-1",
        userId: "customer-1",
        reservationRoom: {
            reservationId: "reservation-1",
            room: {
                unit: { hotel: { id: "hotel-1", name: "Hotel Mar" } },
            },
        },
    },
});

function createRepository(reply) {
    const prisma = {
        reviewComment: { findUnique: vi.fn(async () => reply) },
    };
    return { prisma, repository: createReviewReplyRepository(() => prisma) };
}

describe("reviewReplyRepository.findReplyForNotification", () => {
    it("flattens the reply with its review author, reservation and hotel", async () => {
        const { prisma, repository } = createRepository(REPLY);

        const reply = await repository.findReplyForNotification("reply-1");

        expect(reply).toEqual({
            id: "reply-1",
            content: "Obrigado pela visita!",
            reviewId: "review-1",
            reviewAuthorUserId: "customer-1",
            reservationId: "reservation-1",
            hotel: { id: "hotel-1", name: "Hotel Mar" },
        });
        expect(prisma.reviewComment.findUnique).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: "reply-1" } }),
        );
    });

    it("returns null when the reply does not exist", async () => {
        const { repository } = createRepository(null);

        await expect(
            repository.findReplyForNotification("reply-1"),
        ).resolves.toBeNull();
    });
});
