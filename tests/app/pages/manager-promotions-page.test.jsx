import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerPromotionsPage, {
    metadata,
} from "../../../src/app/(manager)/manager/promotions/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ManagerPromotionsContent } from "../../../src/modules/promotions/components/manager-promotions-content.jsx";

const { requirePageRole } = vi.hoisted(() => ({ requirePageRole: vi.fn() }));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/promotion-service.js", () => ({
    promotionService: { listPromotions: vi.fn() },
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: { listUnits: vi.fn() },
}));
vi.mock("../../../src/services/room-type-service.js", () => ({
    roomTypeService: { listRoomTypes: vi.fn() },
}));
vi.mock("../../../src/services/room-service.js", () => ({
    roomService: { listRooms: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

describe("ManagerPromotionsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(MANAGER);
    });

    it("requires a manager and passes the query and today to the content", async () => {
        const page = await ManagerPromotionsPage({
            searchParams: Promise.resolve({ hotelId: HOTEL_ID, page: "2" }),
        });

        expect(metadata.title).toBe("Promoções | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        const { props } = findElementByType(page, ManagerPromotionsContent);
        expect(props.manager).toBe(MANAGER);
        expect(props.query).toEqual({
            hotelId: HOTEL_ID,
            page: 2,
            pageSize: 10,
        });
        expect(props.today).toMatch(CALENDAR_DATE_PATTERN);
    });

    it("stops when the user is not a manager", async () => {
        requirePageRole.mockRejectedValue(new Error("NEXT_REDIRECT"));

        await expect(
            ManagerPromotionsPage({ searchParams: Promise.resolve({}) }),
        ).rejects.toThrow("NEXT_REDIRECT");
    });
});
