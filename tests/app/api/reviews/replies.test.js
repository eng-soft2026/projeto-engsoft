import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/reviews/[id]/replies/route.js";
import { ConflictError, NotFoundError } from "../../../../src/lib/errors.js";
import {
    HOTEL_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, addReply } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    addReply: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/review-reply-service.js", () => ({
    reviewReplyService: { addReply },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const URL = `http://localhost/api/reviews/${HOTEL_ID}/replies`;

describe("POST /api/reviews/:id/replies", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(MANAGER);
        addReply.mockResolvedValue({ reply: { id: "reply-1" } });
    });

    it("records the manager reply", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { content: " Obrigado! " }),
            createRouteContext(),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            reply: { id: "reply-1" },
        });
        expect(requireRole).toHaveBeenCalledWith(["MANAGER"]);
        expect(addReply).toHaveBeenCalledWith(MANAGER, HOTEL_ID, {
            content: "Obrigado!",
        });
    });

    it.each([
        ["no text", {}],
        ["an empty text", { content: "" }],
        [
            "media with the text (RN080)",
            {
                content: "Obrigado!",
                assetId: "5d0b7a1c-9f33-4c6a-8b7d-3f1c2a4e9e21",
            },
        ],
    ])("answers 400 for %s", async (_, body) => {
        const response = await POST(
            createJsonRequest(URL, "POST", body),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
        expect(addReply).not.toHaveBeenCalled();
    });

    it("answers 400 for a review id that is not a UUID", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { content: "Obrigado!" }),
            createRouteContext("review-1"),
        );

        expect(response.status).toBe(400);
        expect(addReply).not.toHaveBeenCalled();
    });

    it("answers 404 REVIEW_NOT_FOUND for a review of another hotel", async () => {
        addReply.mockRejectedValue(
            new NotFoundError("REVIEW_NOT_FOUND", "Avaliação não encontrada."),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { content: "Obrigado!" }),
            createRouteContext(),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("REVIEW_NOT_FOUND");
    });

    it("answers 409 REVIEW_REPLY_ALREADY_EXISTS for a second reply", async () => {
        addReply.mockRejectedValue(
            new ConflictError(
                "REVIEW_REPLY_ALREADY_EXISTS",
                "Esta avaliação já tem uma resposta do hotel.",
            ),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { content: "Obrigado!" }),
            createRouteContext(),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "REVIEW_REPLY_ALREADY_EXISTS",
        );
    });
});
