import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/reviews/[id]/comments/route.js";
import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
} from "../../../../src/lib/errors.js";
import {
    HOTEL_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, addComment } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    addComment: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/review-comment-service.js", () => ({
    reviewCommentService: { addComment },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const URL = `http://localhost/api/reviews/${HOTEL_ID}/comments`;
const ASSET_IDS = Object.freeze([
    "5d0b7a1c-9f33-4c6a-8b7d-3f1c2a4e9e21",
    "6e1c8b2d-0a44-4d7b-9c8e-4a2d3b5f0a32",
    "7f2d9c3e-1b55-4e8c-8d9f-5b3e4c6a1b43",
    "8a3e0d4f-2c66-4f9d-9e0a-6c4f5d7b2c54",
    "9b4f1e5a-3d77-4a0e-8f1b-7d5a6e8c3d65",
]);

describe("POST /api/reviews/:id/comments", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
        addComment.mockResolvedValue({ comment: { id: "comment-1" } });
    });

    it("records the author comment with its media", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", {
                content: " Voltei e gostei! ",
                assetIds: ASSET_IDS.slice(0, 4),
            }),
            createRouteContext(),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            comment: { id: "comment-1" },
        });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(addComment).toHaveBeenCalledWith(CUSTOMER, HOTEL_ID, {
            content: "Voltei e gostei!",
            assetIds: ASSET_IDS.slice(0, 4),
        });
    });

    it("accepts a comment without media", async () => {
        await POST(
            createJsonRequest(URL, "POST", { content: "Voltei e gostei!" }),
            createRouteContext(),
        );

        expect(addComment).toHaveBeenCalledWith(CUSTOMER, HOTEL_ID, {
            content: "Voltei e gostei!",
            assetIds: [],
        });
    });

    it.each([
        ["no text", { assetIds: [] }],
        ["an empty text", { content: " " }],
        [
            "five media (RN080)",
            { content: "Voltei e gostei!", assetIds: ASSET_IDS },
        ],
        [
            "a repeated media",
            {
                content: "Voltei e gostei!",
                assetIds: [ASSET_IDS[0], ASSET_IDS[0]],
            },
        ],
        ["an unknown key", { content: "Voltei e gostei!", overallScore: 5 }],
    ])("answers 400 for %s", async (_, body) => {
        const response = await POST(
            createJsonRequest(URL, "POST", body),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
        expect(addComment).not.toHaveBeenCalled();
    });

    it("answers 403 for a manager", async () => {
        requireRole.mockRejectedValue(new ForbiddenError("Acesso negado."));

        const response = await POST(
            createJsonRequest(URL, "POST", { content: "Voltei e gostei!" }),
            createRouteContext(),
        );

        expect(response.status).toBe(403);
        expect(addComment).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND for a review of another customer", async () => {
        addComment.mockRejectedValue(
            new NotFoundError("REVIEW_NOT_FOUND", "Avaliação não encontrada."),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { content: "Voltei e gostei!" }),
            createRouteContext(),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("REVIEW_NOT_FOUND");
    });

    it("answers 409 MEDIA_IN_USE for a registered media", async () => {
        addComment.mockRejectedValue(
            new ConflictError("MEDIA_IN_USE", "Esta mídia já está registrada."),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", {
                content: "Voltei e gostei!",
                assetIds: [ASSET_IDS[0]],
            }),
            createRouteContext(),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe("MEDIA_IN_USE");
    });
});
