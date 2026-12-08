import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/public/hotels/[id]/reviews/route.js";
import { NotFoundError } from "../../../../src/lib/errors.js";
import { HOTEL_ID, createRouteContext } from "../../../helpers/http.js";

const { auth, findActiveUser, listHotelReviews } = vi.hoisted(() => ({
    auth: vi.fn(),
    findActiveUser: vi.fn(),
    listHotelReviews: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/auth.js", () => ({ auth }));
vi.mock("../../../../src/services/auth-service.js", () => ({
    authService: { findActiveUser },
}));
vi.mock("../../../../src/services/public-review-service.js", () => ({
    publicReviewService: { listHotelReviews },
}));

const CUSTOMER = { id: "customer-1", role: "CUSTOMER", isActive: true };
const PAGE_RESULT = { items: [], page: 1, pageSize: 20, total: 0 };

function createRequest(query = "") {
    return new Request(
        `http://localhost/api/public/hotels/${HOTEL_ID}/reviews${query}`,
    );
}

describe("GET /api/public/hotels/:id/reviews", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        auth.mockResolvedValue(null);
        listHotelReviews.mockResolvedValue(PAGE_RESULT);
    });

    it("answers 200 without a session and with the default page", async () => {
        const response = await GET(createRequest(), createRouteContext());

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            success: true,
            data: PAGE_RESULT,
        });
        expect(listHotelReviews).toHaveBeenCalledWith(
            HOTEL_ID,
            { page: 1, pageSize: 20 },
            null,
        );
    });

    it("passes the signed-in viewer so own reviews can be marked", async () => {
        auth.mockResolvedValue({ user: { id: CUSTOMER.id } });
        findActiveUser.mockResolvedValue(CUSTOMER);

        await GET(createRequest("?page=2&pageSize=5"), createRouteContext());

        expect(listHotelReviews).toHaveBeenCalledWith(
            HOTEL_ID,
            { page: 2, pageSize: 5 },
            CUSTOMER,
        );
    });

    it("answers 400 for an invalid page", async () => {
        const response = await GET(
            createRequest("?page=0"),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
        expect(listHotelReviews).not.toHaveBeenCalled();
    });

    it("answers 400 for an invalid hotel id", async () => {
        const response = await GET(
            createRequest(),
            createRouteContext("not-a-uuid"),
        );

        expect(response.status).toBe(400);
        expect(listHotelReviews).not.toHaveBeenCalled();
    });

    it("answers 404 when the hotel is not published", async () => {
        listHotelReviews.mockRejectedValue(
            new NotFoundError("HOTEL_NOT_FOUND", "Hotel não encontrado."),
        );

        const response = await GET(createRequest(), createRouteContext());

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("HOTEL_NOT_FOUND");
    });
});
