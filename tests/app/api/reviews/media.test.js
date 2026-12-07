import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/reviews/[id]/media/route.js";
import { ConflictError } from "../../../../src/lib/errors.js";
import {
    HOTEL_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, addMedia } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    addMedia: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/review-media-service.js", () => ({
    reviewMediaService: { addMedia },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const ASSET_ID = "5d0b7a1c-9f33-4c6a-8b7d-3f1c2a4e9e21";
const URL = `http://localhost/api/reviews/${HOTEL_ID}/media`;

describe("POST /api/reviews/:id/media", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
        addMedia.mockResolvedValue({ media: { id: "media-1" } });
    });

    it("registers the uploaded asset for the review author", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { assetId: ASSET_ID }),
            createRouteContext(),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({
            media: { id: "media-1" },
        });
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(addMedia).toHaveBeenCalledWith(CUSTOMER, HOTEL_ID, {
            assetId: ASSET_ID,
        });
    });

    it.each([
        ["an asset id that is not a UUID", { assetId: "foto-1" }],
        ["no asset id", {}],
    ])("answers 400 for %s", async (_, body) => {
        const response = await POST(
            createJsonRequest(URL, "POST", body),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect(addMedia).not.toHaveBeenCalled();
    });

    it("answers 400 for a review id that is not a UUID", async () => {
        const response = await POST(
            createJsonRequest(URL, "POST", { assetId: ASSET_ID }),
            createRouteContext("review-1"),
        );

        expect(response.status).toBe(400);
        expect(addMedia).not.toHaveBeenCalled();
    });

    it("answers 409 REVIEW_MEDIA_LIMIT_REACHED for the fifth media", async () => {
        addMedia.mockRejectedValue(
            new ConflictError(
                "REVIEW_MEDIA_LIMIT_REACHED",
                "A avaliação pode ter no máximo 4 mídias.",
            ),
        );

        const response = await POST(
            createJsonRequest(URL, "POST", { assetId: ASSET_ID }),
            createRouteContext(),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "REVIEW_MEDIA_LIMIT_REACHED",
        );
    });
});
