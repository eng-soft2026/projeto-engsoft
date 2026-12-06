import { beforeEach, describe, expect, it, vi } from "vitest";
import CheckoutPage from "../../../src/app/(customer)/checkout/page.jsx";
import {
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../../../src/lib/errors.js";
import { UNAVAILABLE_UNIT_MESSAGE } from "../../../src/modules/checkout/checkout-presenter.js";
import { buildCheckoutHref } from "../../../src/modules/checkout/checkout-query.js";
import { CheckoutView } from "../../../src/modules/checkout/components/checkout-view.jsx";
import { UNBOOKABLE_STAY_MESSAGE } from "../../../src/modules/units/public-unit-presenter.js";

const { getUnit, listAvailableRooms, quoteStay } = vi.hoisted(() => ({
    getUnit: vi.fn(),
    listAvailableRooms: vi.fn(),
    quoteStay: vi.fn(),
}));

vi.mock("../../../src/services/public-catalog-service.js", () => ({
    publicCatalogService: { getUnit },
}));
vi.mock("../../../src/services/availability-service.js", () => ({
    availabilityService: { listAvailableRooms },
}));
vi.mock("../../../src/services/pricing-service.js", () => ({
    pricingService: { quoteStay },
}));

const UNIT_ID = "0b6f1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const ROOM_A = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const ROOM_B = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a";

const QUERY = Object.freeze({
    unitId: UNIT_ID,
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    roomIds: [ROOM_A, ROOM_B],
});

const SEARCH_PARAMS = Object.freeze({
    ...QUERY,
    roomIds: `${ROOM_A},${ROOM_B}`,
});

function buildRoom(id, number) {
    return {
        id,
        number,
        floor: 1,
        isAccessible: false,
        roomType: { id: `type-${number}`, name: "Standard", maxGuests: 2 },
    };
}

const UNIT = Object.freeze({
    id: UNIT_ID,
    name: "Unidade Centro",
    checkInTime: "14:00",
    checkOutTime: "12:00",
    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
    rooms: [buildRoom(ROOM_A, "101"), buildRoom(ROOM_B, "102")],
});

const QUOTE = Object.freeze({
    checkIn: QUERY.checkIn,
    checkOut: QUERY.checkOut,
    nightCount: 2,
    rooms: [
        {
            roomId: ROOM_A,
            nights: [
                { stayDate: "2027-03-10", appliedPrice: "250.00" },
                { stayDate: "2027-03-11", appliedPrice: "250.00" },
            ],
            subtotalAmount: "500.00",
            discountAmount: "0.00",
            serviceFee: "50.00",
            totalPrice: "550.00",
        },
    ],
    totals: {
        subtotalAmount: "500.00",
        discountAmount: "0.00",
        serviceFee: "50.00",
        totalAmount: "550.00",
    },
});

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    for (const child of [element.props?.children].flat()) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

async function renderViewProps(searchParams) {
    const page = await CheckoutPage({
        searchParams: Promise.resolve(searchParams),
    });
    return findElementByType(page, CheckoutView).props;
}

describe("CheckoutPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getUnit.mockResolvedValue(UNIT);
        listAvailableRooms.mockResolvedValue({ rooms: [UNIT.rooms[0]] });
        quoteStay.mockResolvedValue(QUOTE);
    });

    it("waits for the cart when the URL has no stay", async () => {
        const props = await renderViewProps({});

        expect(props).toEqual({ currentHref: null, checkout: null });
        expect(getUnit).not.toHaveBeenCalled();
    });

    it("quotes only the available rooms on the server and flags the others", async () => {
        const { currentHref, checkout } = await renderViewProps(SEARCH_PARAMS);

        expect(currentHref).toBe(buildCheckoutHref(QUERY));
        expect(listAvailableRooms).toHaveBeenCalledWith({
            unitId: UNIT_ID,
            checkIn: QUERY.checkIn,
            checkOut: QUERY.checkOut,
            guests: 1,
        });
        expect(quoteStay).toHaveBeenCalledWith({
            roomIds: [ROOM_A],
            checkIn: QUERY.checkIn,
            checkOut: QUERY.checkOut,
        });
        expect(checkout.hasUnavailableRooms).toBe(true);
        expect(checkout.cartRooms.map((room) => room.isAvailable)).toEqual([
            true,
            false,
        ]);
        expect(checkout.rooms[0].totalPrice).toBe("550.00");
        expect(checkout.totals.totalAmount).toBe("550.00");
    });

    it("does not quote when no room is available", async () => {
        listAvailableRooms.mockResolvedValue({ rooms: [] });

        const { checkout } = await renderViewProps(SEARCH_PARAMS);

        expect(quoteStay).not.toHaveBeenCalled();
        expect(checkout.totals).toBeNull();
    });

    it("reports a unit that is no longer public", async () => {
        getUnit.mockRejectedValue(
            new NotFoundError(ERROR_CODES.UNIT_NOT_FOUND, "Unit not found."),
        );

        const { checkout } = await renderViewProps(SEARCH_PARAMS);

        expect(checkout).toEqual({ error: UNAVAILABLE_UNIT_MESSAGE });
    });

    it("reports dates that cannot be booked", async () => {
        listAvailableRooms.mockRejectedValue(
            new ValidationError("Invalid period."),
        );

        const { checkout } = await renderViewProps(SEARCH_PARAMS);

        expect(checkout).toEqual({ error: UNBOOKABLE_STAY_MESSAGE });
    });

    it("rethrows an unexpected failure", async () => {
        quoteStay.mockRejectedValue(new Error("boom"));

        await expect(
            CheckoutPage({ searchParams: Promise.resolve(SEARCH_PARAMS) }),
        ).rejects.toThrow("boom");
    });
});
