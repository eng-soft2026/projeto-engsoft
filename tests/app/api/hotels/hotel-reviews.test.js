import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/hotels/[id]/reviews/route.js";
import { ForbiddenError, NotFoundError } from "../../../../src/lib/errors.js";
import { HOTEL_ID, createRouteContext } from "../../../helpers/http.js";

const { requireRole, listHotelReviews } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    listHotelReviews: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/manager-review-service.js", () => ({
    managerReviewService: { listHotelReviews },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const PAGE_RESULT = Object.freeze({
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
});

function createRequest(query = "") {
    return new Request(
        `http://localhost/api/hotels/${HOTEL_ID}/reviews${query}`,
    );
}

describe("GET /api/hotels/:id/reviews", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(MANAGER);
        listHotelReviews.mockResolvedValue(PAGE_RESULT);
    });

    it("lists the hotel reviews to a manager", async () => {
        const response = await GET(
            createRequest("?page=2&pageSize=5"),
            createRouteContext(),
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            success: true,
            data: PAGE_RESULT,
        });
        expect(requireRole).toHaveBeenCalledWith(["MANAGER"]);
        expect(listHotelReviews).toHaveBeenCalledWith(MANAGER, HOTEL_ID, {
            page: 2,
            pageSize: 5,
        });
    });

    it("answers 403 to another role", async () => {
        requireRole.mockRejectedValue(new ForbiddenError("Sem permissão."));

        const response = await GET(createRequest(), createRouteContext());

        expect(response.status).toBe(403);
        expect(listHotelReviews).not.toHaveBeenCalled();
    });

    it("answers 400 for an invalid page", async () => {
        const response = await GET(
            createRequest("?page=0"),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect(listHotelReviews).not.toHaveBeenCalled();
    });

    it("answers 404 for a hotel the manager does not manage", async () => {
        listHotelReviews.mockRejectedValue(
            new NotFoundError("HOTEL_NOT_FOUND", "Hotel não encontrado."),
        );

        const response = await GET(createRequest(), createRouteContext());

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("HOTEL_NOT_FOUND");
    });
});
