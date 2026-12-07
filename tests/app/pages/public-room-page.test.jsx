import { beforeEach, describe, expect, it, vi } from "vitest";
import PublicRoomPage, {
    generateMetadata,
} from "../../../src/app/rooms/[id]/page.jsx";
import {
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../../../src/lib/errors.js";
import { PublicHotelGallery } from "../../../src/modules/hotels/components/public-hotel-gallery.jsx";
import {
    PublicRoomHeader,
    PublicRoomPriceSummary,
} from "../../../src/modules/rooms/components/public-room-sections.jsx";
import { RoomBookingPanel } from "../../../src/modules/rooms/components/room-booking-panel.jsx";
import {
    MISSING_STAY_MESSAGE,
    UNAVAILABLE_ROOM_MESSAGE,
} from "../../../src/modules/rooms/public-room-presenter.js";
import { UNBOOKABLE_STAY_MESSAGE } from "../../../src/modules/units/public-unit-presenter.js";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { FavoriteButton } from "../../../src/modules/favorites/components/favorite-button.jsx";

const {
    getRoom,
    listAvailableRooms,
    quoteStay,
    notFound,
    requirePageAuth,
    requirePageRole,
    getCurrentUser,
} = vi.hoisted(() => ({
    getRoom: vi.fn(),
    listAvailableRooms: vi.fn(),
    quoteStay: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
    requirePageAuth: vi.fn(),
    requirePageRole: vi.fn(),
    getCurrentUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/services/public-catalog-service.js", () => ({
    publicCatalogService: { getRoom },
}));
vi.mock("../../../src/services/availability-service.js", () => ({
    availabilityService: { listAvailableRooms },
}));
vi.mock("../../../src/services/pricing-service.js", () => ({
    pricingService: { quoteStay },
}));
vi.mock("../../../src/modules/auth/guards.js", () => ({
    getCurrentUser,
    requirePageAuth,
    requirePageRole,
}));

const ROOM_ID = "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
const STAY = Object.freeze({
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
});

const ROOM = Object.freeze({
    id: ROOM_ID,
    number: "101",
    floor: 1,
    isAccessible: false,
    effectivePrice: "250.00",
    amenities: [],
    roomType: {
        id: "type-1",
        name: "Standard",
        description: null,
        maxGuests: 2,
        areaM2: "20.00",
        beds: [{ bedType: "DOUBLE", quantity: 1 }],
        amenities: [],
        images: [{ id: "img-1", url: "https://img.test/1.jpg", position: 0 }],
    },
    unit: {
        id: "unit-1",
        name: "Unidade Centro",
        checkInTime: "14:00",
        checkOutTime: "12:00",
        address: null,
    },
    hotel: { id: "hotel-1", name: "Pousada Serra Azul", category: "Pousada" },
});

const QUOTE = Object.freeze({
    ...STAY,
    nightCount: 2,
    rooms: [
        {
            roomId: ROOM_ID,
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
});

function buildProps({ id = ROOM_ID, searchParams = {} } = {}) {
    return {
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve(searchParams),
    };
}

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

describe("PublicRoomPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getRoom.mockResolvedValue(ROOM);
        listAvailableRooms.mockResolvedValue({ rooms: [{ id: ROOM_ID }] });
        quoteStay.mockResolvedValue(QUOTE);
        getCurrentUser.mockResolvedValue(null);
    });

    it("passes the viewer to the favorite button", async () => {
        getCurrentUser.mockResolvedValue({
            id: "manager-1",
            role: USER_ROLES.MANAGER,
        });

        const page = await PublicRoomPage(buildProps());

        expect(findElementByType(page, FavoriteButton).props).toMatchObject({
            kind: "room",
            targetId: ROOM_ID,
            isSignedIn: true,
            isCustomer: false,
        });
    });

    it("renders the room without login and disables booking without dates", async () => {
        const page = await PublicRoomPage(buildProps());

        expect(getRoom).toHaveBeenCalledWith(ROOM_ID);
        expect(requirePageAuth).not.toHaveBeenCalled();
        expect(requirePageRole).not.toHaveBeenCalled();
        expect(listAvailableRooms).not.toHaveBeenCalled();
        expect(quoteStay).not.toHaveBeenCalled();
        expect(findElementByType(page, PublicRoomHeader).props.room).toBe(ROOM);
        expect(findElementByType(page, PublicHotelGallery).props.images).toBe(
            ROOM.roomType.images,
        );
        expect(findElementByType(page, PublicRoomPriceSummary)).toBeNull();
        expect(findElementByType(page, RoomBookingPanel).props).toMatchObject({
            roomId: ROOM_ID,
            unitId: "unit-1",
            checkIn: null,
            checkOut: null,
            isBookable: false,
            reason: MISSING_STAY_MESSAGE,
        });
    });

    it("shows the server price summary and enables booking when the room is free", async () => {
        const page = await PublicRoomPage(buildProps({ searchParams: STAY }));

        expect(quoteStay).toHaveBeenCalledWith({
            roomIds: [ROOM_ID],
            ...STAY,
        });
        expect(listAvailableRooms).toHaveBeenCalledWith({
            unitId: "unit-1",
            ...STAY,
            guests: 1,
        });
        expect(
            findElementByType(page, PublicRoomPriceSummary).props.summary,
        ).toMatchObject({
            nightCount: 2,
            nightGroups: [{ price: "250.00", nightCount: 2, amount: "500.00" }],
            totalPrice: "550.00",
        });
        expect(findElementByType(page, RoomBookingPanel).props).toMatchObject({
            ...STAY,
            isBookable: true,
            reason: null,
        });
    });

    it("disables booking when the room is not available in the stay", async () => {
        listAvailableRooms.mockResolvedValue({ rooms: [{ id: "other" }] });

        const page = await PublicRoomPage(buildProps({ searchParams: STAY }));

        expect(findElementByType(page, RoomBookingPanel).props).toMatchObject({
            isBookable: false,
            reason: UNAVAILABLE_ROOM_MESSAGE,
        });
    });

    it("shows an alert for dates that cannot be booked", async () => {
        listAvailableRooms.mockRejectedValue(
            new ValidationError("Período inválido."),
        );

        const page = await PublicRoomPage(buildProps({ searchParams: STAY }));

        expect(findElementByType(page, PublicRoomPriceSummary)).toBeNull();
        expect(JSON.stringify(page)).toContain(UNBOOKABLE_STAY_MESSAGE);
        expect(findElementByType(page, RoomBookingPanel).props.isBookable).toBe(
            false,
        );
    });

    it("shows the validation message for invalid stay params", async () => {
        const page = await PublicRoomPage(
            buildProps({ searchParams: { checkIn: "2027-03-10" } }),
        );

        expect(quoteStay).not.toHaveBeenCalled();
        expect(findElementByType(page, RoomBookingPanel).props.isBookable).toBe(
            false,
        );
    });

    it("rethrows unexpected stay errors", async () => {
        quoteStay.mockRejectedValue(new Error("boom"));

        await expect(
            PublicRoomPage(buildProps({ searchParams: STAY })),
        ).rejects.toThrow("boom");
    });

    it("answers 404 for an unknown or malformed room", async () => {
        getRoom.mockRejectedValue(
            new NotFoundError(ERROR_CODES.ROOM_NOT_FOUND, "Room not found."),
        );

        await expect(PublicRoomPage(buildProps())).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        await expect(
            PublicRoomPage(buildProps({ id: "not-a-uuid" })),
        ).rejects.toThrow("NEXT_NOT_FOUND");
        expect(getRoom).toHaveBeenCalledTimes(1);
    });

    it("builds metadata for the room", async () => {
        const metadata = await generateMetadata(buildProps());

        expect(metadata.title).toContain("Quarto 101 · Standard");
    });
});
