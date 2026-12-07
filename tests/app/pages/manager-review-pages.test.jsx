import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerReviewsPage, {
    metadata,
} from "../../../src/app/(manager)/manager/reviews/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ManagerReviewsContent } from "../../../src/modules/reviews/components/manager-reviews-content.jsx";

const { requirePageRole } = vi.hoisted(() => ({ requirePageRole: vi.fn() }));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/manager-review-service.js", () => ({
    managerReviewService: { listHotelReviews: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

describe("ManagerReviewsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(MANAGER);
    });

    it("requires a manager and passes the parsed query to the content", async () => {
        const page = await ManagerReviewsPage({
            searchParams: Promise.resolve({ hotelId: HOTEL_ID, page: "2" }),
        });

        expect(metadata.title).toBe("Avaliações | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        expect(findElementByType(page, ManagerReviewsContent).props).toEqual({
            manager: MANAGER,
            query: { hotelId: HOTEL_ID, page: 2, pageSize: 10 },
        });
    });

    it("stops when the user is not a manager", async () => {
        requirePageRole.mockRejectedValue(new Error("NEXT_REDIRECT"));

        await expect(
            ManagerReviewsPage({ searchParams: Promise.resolve({}) }),
        ).rejects.toThrow("NEXT_REDIRECT");
    });
});
