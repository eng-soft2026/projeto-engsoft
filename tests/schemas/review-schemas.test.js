import { describe, expect, it } from "vitest";
import {
    createReviewCommentSchema,
    createReviewReplySchema,
    createReviewReportSchema,
    createReviewSchema,
} from "../../src/schemas/review-schemas.js";
import {
    buildReviewCommentInput,
    buildReviewInput,
    buildReviewReplyInput,
    buildReviewReportInput,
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

const ASSET_IDS = Object.freeze([
    "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33",
    "4a2d3b5f-9c8e-4d7b-8a32-6e1c8b2d0a44",
    "5b3e4c6a-0d9f-4e8c-9b43-7f2d9c3e1b55",
    "6c4f5d7b-1e0a-4f9d-8c54-8a3e0d4f2c66",
    "7d5a6e8c-2f1b-4a0e-9d65-9b4f1e5a3d77",
]);

describe("createReviewCommentSchema", () => {
    it("accepts the text, trimmed, with up to four media (RN080)", () => {
        const result = createReviewCommentSchema.parse(
            buildReviewCommentInput({
                content: "  Voltei!  ",
                assetIds: ASSET_IDS.slice(0, 4),
            }),
        );

        expect(result).toEqual({
            content: "Voltei!",
            assetIds: ASSET_IDS.slice(0, 4),
        });
    });

    it("defaults to no media", () => {
        const result = createReviewCommentSchema.parse({ content: "Voltei!" });

        expect(result.assetIds).toEqual([]);
    });

    it.each([
        ["an empty text", { content: "" }],
        ["more than 2000 characters", { content: "a".repeat(2001) }],
        ["a fifth media (RN080)", { assetIds: ASSET_IDS }],
        ["a repeated media", { assetIds: [ASSET_IDS[0], ASSET_IDS[0]] }],
        ["an invalid media id", { assetIds: ["asset-1"] }],
        ["an unknown key", { overallScore: 5 }],
    ])("refuses %s", (_, overrides) => {
        const result = createReviewCommentSchema.safeParse(
            buildReviewCommentInput(overrides),
        );

        expect(result.success).toBe(false);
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

describe("createReviewReportSchema", () => {
    it("accepts the reason, trimmed", () => {
        const result = createReviewReportSchema.parse(
            buildReviewReportInput({ reason: "  Conteúdo ofensivo.  " }),
        );

        expect(result).toEqual({ reason: "Conteúdo ofensivo." });
    });

    it("accepts a reason of 1000 characters", () => {
        const reason = "a".repeat(1000);

        expect(createReviewReportSchema.parse({ reason })).toEqual({ reason });
    });

    it.each([
        ["no reason", {}],
        ["only spaces", { reason: "   " }],
        ["more than 1000 characters", { reason: "a".repeat(1001) }],
        ["a number", { reason: 10 }],
        ["another key", { reason: "Ofensiva.", status: "ACCEPTED" }],
    ])("refuses %s", (_, input) => {
        expect(createReviewReportSchema.safeParse(input).success).toBe(false);
    });
});
