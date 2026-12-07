import { describe, expect, it, vi } from "vitest";
import { createReviewReplyService } from "../../src/services/review-reply-service.js";
import { buildReviewReplyInput } from "../helpers/factories/review-factory.js";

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
const REVIEW_AUTHOR_ID = "customer-1";

function createWorld({ hasReply = false, publishError = null } = {}) {
    const calls = [];
    const reviewReplyRepository = {
        findReviewHotel: vi.fn(async (id) =>
            id === REVIEW_ID
                ? {
                      id,
                      userId: REVIEW_AUTHOR_ID,
                      hotel: {
                          id: HOTEL_ID,
                          ownerUserId: OWNER.id,
                          managers: [{ userId: ADDITIONAL_MANAGER.id }],
                      },
                  }
                : null,
        ),
        lockReview: vi.fn(async () => calls.push("lock")),
        hasManagerReply: vi.fn(async () => {
            calls.push("check");
            return hasReply;
        }),
        create: vi.fn(async (data) => {
            calls.push("create");
            return {
                id: "reply-1",
                reviewId: data.reviewId,
                authorUserId: data.authorUserId,
                content: data.content,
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
    const reviewEvents = {
        publish: vi.fn(async () => {
            calls.push("publish");
            if (publishError) {
                throw publishError;
            }
        }),
    };
    const logger = { error: vi.fn() };
    const service = createReviewReplyService({
        reviewReplyRepository,
        transactionRunner,
        reviewEvents,
        logger,
    });
    return {
        service,
        calls,
        reviewReplyRepository,
        reviewEvents,
        logger,
    };
}

describe("reviewReplyService.addReply", () => {
    it.each([
        ["the hotel owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
    ])("records the public reply of %s (RN056)", async (_, manager) => {
        const world = createWorld();

        const result = await world.service.addReply(
            manager,
            REVIEW_ID,
            buildReviewReplyInput({ content: "Obrigado!" }),
        );

        expect(result).toEqual({
            reply: {
                id: "reply-1",
                reviewId: REVIEW_ID,
                authorUserId: manager.id,
                content: "Obrigado!",
                createdAt: CREATED_AT,
            },
        });
        expect(world.reviewReplyRepository.create).toHaveBeenCalledWith(
            {
                reviewId: REVIEW_ID,
                authorUserId: manager.id,
                content: "Obrigado!",
            },
            TRANSACTION_CLIENT,
        );
    });

    it("checks for an existing reply under the review lock", async () => {
        const world = createWorld();

        await world.service.addReply(OWNER, REVIEW_ID, buildReviewReplyInput());

        expect(world.calls).toEqual([
            "lock",
            "check",
            "create",
            "commit",
            "publish",
        ]);
        expect(world.reviewReplyRepository.lockReview).toHaveBeenCalledWith(
            REVIEW_ID,
            TRANSACTION_CLIENT,
        );
        expect(
            world.reviewReplyRepository.hasManagerReply,
        ).toHaveBeenCalledWith(REVIEW_ID, TRANSACTION_CLIENT);
    });

    it("publishes REVIEW_REPLIED after the commit", async () => {
        const world = createWorld();

        await world.service.addReply(
            ADDITIONAL_MANAGER,
            REVIEW_ID,
            buildReviewReplyInput(),
        );

        expect(world.reviewEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: "REVIEW_REPLIED",
                reviewId: REVIEW_ID,
                replyId: "reply-1",
                hotelId: HOTEL_ID,
                reviewAuthorUserId: REVIEW_AUTHOR_ID,
                managerUserId: ADDITIONAL_MANAGER.id,
            }),
        );
    });

    it("answers 404 REVIEW_NOT_FOUND to a manager of another hotel", async () => {
        const world = createWorld();

        await expect(
            world.service.addReply(
                OTHER_MANAGER,
                REVIEW_ID,
                buildReviewReplyInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
        expect(world.reviewReplyRepository.create).not.toHaveBeenCalled();
        expect(world.reviewEvents.publish).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND for an unknown review", async () => {
        const world = createWorld();

        await expect(
            world.service.addReply(
                OWNER,
                "00000000-0000-4000-8000-000000000000",
                buildReviewReplyInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_NOT_FOUND" });
    });

    it("refuses a second reply with 409 REVIEW_REPLY_ALREADY_EXISTS", async () => {
        const world = createWorld({ hasReply: true });

        await expect(
            world.service.addReply(
                ADDITIONAL_MANAGER,
                REVIEW_ID,
                buildReviewReplyInput(),
            ),
        ).rejects.toMatchObject({ code: "REVIEW_REPLY_ALREADY_EXISTS" });
        expect(world.reviewReplyRepository.create).not.toHaveBeenCalled();
        expect(world.reviewEvents.publish).not.toHaveBeenCalled();
    });

    it("keeps the reply and logs when the event cannot be published", async () => {
        const world = createWorld({ publishError: new Error("broker down") });

        const result = await world.service.addReply(
            OWNER,
            REVIEW_ID,
            buildReviewReplyInput(),
        );

        expect(result.reply.id).toBe("reply-1");
        expect(world.logger.error).toHaveBeenCalledWith(
            "Failed to publish review event",
            expect.objectContaining({ type: "REVIEW_REPLIED" }),
        );
    });
});
