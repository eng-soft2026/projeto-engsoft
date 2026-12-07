import { describe, expect, it } from "vitest";
import {
    createReviewReplySchema,
    createReviewSchema,
} from "../../src/schemas/review-schemas.js";
import {
    buildReviewInput,
    buildReviewReplyInput,
} from "../helpers/factories/review-factory.js";

describe("createReviewSchema", () => {
    it("accepts an overall score, the five criteria and a comment", () => {
        const input = buildReviewInput();

        expect(createReviewSchema.parse(input)).toEqual(input);
    });

    it("trims the comment", () => {
        const result = createReviewSchema.parse(
            buildReviewInput({ comment: "  Muito bom.  " }),
        );

        expect(result.comment).toBe("Muito bom.");
    });

    it.each([0, 6, 4.5, "5", null])(
        "refuses the overall score %s (RN052)",
        (overallScore) => {
            const result = createReviewSchema.safeParse(
                buildReviewInput({ overallScore }),
            );

            expect(result.success).toBe(false);
            expect(result.error.issues[0].path).toEqual(["overallScore"]);
        },
    );

    it.each(["cleanliness", "location", "service", "comfort", "valueForMoney"])(
        "refuses an out-of-range %s score (RN053)",
        (criterion) => {
            const input = buildReviewInput();
            const result = createReviewSchema.safeParse({
                ...input,
                scores: { ...input.scores, [criterion]: 6 },
            });

            expect(result.success).toBe(false);
            expect(result.error.issues[0].path).toEqual(["scores", criterion]);
        },
    );

    it("refuses a missing criterion", () => {
        const input = buildReviewInput();
        const { comfort, ...scores } = input.scores;
        const result = createReviewSchema.safeParse({ ...input, scores });

        expect(comfort).toBe(4);
        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["scores", "comfort"]);
    });

    it.each([
        ["empty", "   "],
        ["too long", "a".repeat(2001)],
    ])("refuses a %s comment", (_name, comment) => {
        const result = createReviewSchema.safeParse(
            buildReviewInput({ comment }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["comment"]);
    });

    it("accepts a comment of 2000 characters", () => {
        const result = createReviewSchema.safeParse(
            buildReviewInput({ comment: "a".repeat(2000) }),
        );

        expect(result.success).toBe(true);
    });

    it("refuses an invalid reservation room id", () => {
        const result = createReviewSchema.safeParse(
            buildReviewInput({ reservationRoomId: "not-a-uuid" }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path).toEqual(["reservationRoomId"]);
    });
});

describe("createReviewReplySchema", () => {
    it("accepts the reply text, trimmed", () => {
        const result = createReviewReplySchema.parse(
            buildReviewReplyInput({ content: "  Obrigado!  " }),
        );

        expect(result).toEqual({ content: "Obrigado!" });
    });

    it.each([
        ["an empty text", ""],
        ["only spaces", "   "],
        ["more than 2000 characters", "a".repeat(2001)],
        ["a number", 10],
    ])("refuses %s", (_, content) => {
        const result = createReviewReplySchema.safeParse({ content });

        expect(result.success).toBe(false);
    });

    it.each([
        ["an asset id", { assetId: "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33" }],
        ["a media list", { media: [] }],
    ])("refuses %s, the reply is text only (RN080)", (_, extra) => {
        const result = createReviewReplySchema.safeParse(
            buildReviewReplyInput(extra),
        );

        expect(result.success).toBe(false);
    });
});
