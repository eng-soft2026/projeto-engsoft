import { beforeEach, describe, expect, it, vi } from "vitest";
import PublicUnitPage, {
    generateMetadata,
} from "../../../src/app/units/[id]/page.jsx";
import {
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../../../src/lib/errors.js";
import {
    PublicUnitContact,
    PublicUnitHeader,
    PublicUnitLocation,
    PublicUnitRooms,
} from "../../../src/modules/units/components/public-unit-sections.jsx";
import { UNBOOKABLE_STAY_MESSAGE } from "../../../src/modules/units/public-unit-presenter.js";

const {
    getUnit,
    listAvailableRooms,
    notFound,
    requirePageAuth,
    requirePageRole,
} = vi.hoisted(() => ({
    getUnit: vi.fn(),
    listAvailableRooms: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
    requirePageAuth: vi.fn(),
    requirePageRole: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/services/public-catalog-service.js", () => ({
    publicCatalogService: { getUnit },
}));
vi.mock("../../../src/services/availability-service.js", () => ({
    availabilityService: { listAvailableRooms },
}));
vi.mock("../../../src/modules/auth/guards.js", () => ({
    requirePageAuth,
    requirePageRole,
}));

const UNIT_ID = "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f";
const STAY = Object.freeze({
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    adults: "2",
    children: "1",
    rooms: "1",
});

function buildRoom(id, number) {
    return {
        id,
        number,
        floor: 1,
        isAccessible: false,
        effectivePrice: "250.00",
        roomType: {
            id: "type-1",
            name: "Standard",
            maxGuests: 3,
            areaM2: "20.00",
        },
    };
}

const UNIT = Object.freeze({
    id: UNIT_ID,
    name: "Unidade Centro",
    email: "centro@pousada.test",
    checkInTime: "14:00",
    checkOutTime: "12:00",
    address: {
        zipCode: "95670000",
        street: "Rua das Hortênsias",
        number: "100",
        complement: null,
        neighborhood: "Centro",
        city: "Gramado",
        state: "RS",
        latitude: "-29.3787000",
        longitude: "-50.8740000",
    },
    phones: [{ id: "ph-1", phone: "54999998888" }],
    images: [],
    amenities: [],
    hotel: { id: "hotel-1", name: "Pousada Serra Azul", category: "Pousada" },
    rooms: [buildRoom("room-1", "101"), buildRoom("room-2", "102")],
});

function buildProps({ id = UNIT_ID, searchParams = {} } = {}) {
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

describe("PublicUnitPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getUnit.mockResolvedValue(UNIT);
        listAvailableRooms.mockResolvedValue({
            rooms: [{ id: "room-2" }],
        });
    });

    it("renders the unit without login and lists every room without dates", async () => {
        const page = await PublicUnitPage(buildProps());

        expect(getUnit).toHaveBeenCalledWith(UNIT_ID);
        expect(requirePageAuth).not.toHaveBeenCalled();
        expect(requirePageRole).not.toHaveBeenCalled();
        expect(listAvailableRooms).not.toHaveBeenCalled();
        expect(findElementByType(page, PublicUnitHeader).props.unit).toBe(UNIT);
        expect(findElementByType(page, PublicUnitContact).props.unit).toBe(
            UNIT,
        );
        const rooms = findElementByType(page, PublicUnitRooms).props;
        expect(rooms.rooms).toBe(UNIT.rooms);
        expect(rooms.hasDates).toBe(false);
        expect(rooms.stayError).toBeNull();
    });

    it("hides rooms that are not available for the search dates", async () => {
        const page = await PublicUnitPage(buildProps({ searchParams: STAY }));

        expect(listAvailableRooms).toHaveBeenCalledWith({
            unitId: UNIT_ID,
            checkIn: STAY.checkIn,
            checkOut: STAY.checkOut,
            guests: 1,
        });
        const rooms = findElementByType(page, PublicUnitRooms).props;
        expect(rooms.rooms.map(({ id }) => id)).toEqual(["room-2"]);
        expect(rooms.hasDates).toBe(true);
    });

    it("keeps only the stay params for the room links", async () => {
        const page = await PublicUnitPage(
            buildProps({ searchParams: { ...STAY, q: "Gramado", page: "2" } }),
        );

        expect(
            findElementByType(page, PublicUnitRooms).props.stayParams,
        ).toEqual(STAY);
    });

    it("shows the validation message for an incomplete stay", async () => {
        const page = await PublicUnitPage(
            buildProps({ searchParams: { checkIn: STAY.checkIn } }),
        );

        expect(listAvailableRooms).not.toHaveBeenCalled();
        const rooms = findElementByType(page, PublicUnitRooms).props;
        expect(rooms.rooms).toBe(UNIT.rooms);
        expect(rooms.stayError).toEqual(expect.any(String));
    });

    it("shows every room with a message when the dates cannot be booked", async () => {
        listAvailableRooms.mockRejectedValue(
            new ValidationError(
                "Check-in must not be in the past.",
                ERROR_CODES.INVALID_BOOKING_PERIOD,
            ),
        );

        const page = await PublicUnitPage(buildProps({ searchParams: STAY }));

        const rooms = findElementByType(page, PublicUnitRooms).props;
        expect(rooms.rooms).toBe(UNIT.rooms);
        expect(rooms.hasDates).toBe(false);
        expect(rooms.stayError).toBe(UNBOOKABLE_STAY_MESSAGE);
    });

    it("passes numeric coordinates to the map", async () => {
        const page = await PublicUnitPage(buildProps());

        expect(
            findElementByType(page, PublicUnitLocation).props.coordinates,
        ).toEqual({ latitude: -29.3787, longitude: -50.874 });
    });

    it("answers 404 for a unit that is not public", async () => {
        getUnit.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.UNIT_NOT_FOUND,
                "Unidade não encontrada.",
            ),
        );

        await expect(PublicUnitPage(buildProps())).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        expect(notFound).toHaveBeenCalledTimes(1);
    });

    it("answers 404 for an invalid id without reading the catalog", async () => {
        await expect(PublicUnitPage(buildProps({ id: "abc" }))).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        expect(getUnit).not.toHaveBeenCalled();
    });

    it("rethrows unexpected availability errors", async () => {
        listAvailableRooms.mockRejectedValue(new Error("database down"));

        await expect(
            PublicUnitPage(buildProps({ searchParams: STAY })),
        ).rejects.toThrow("database down");
    });
});

describe("generateMetadata", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("uses the unit and hotel names", async () => {
        getUnit.mockResolvedValue(UNIT);

        await expect(generateMetadata(buildProps())).resolves.toEqual({
            title: "Unidade Centro - Pousada Serra Azul | Reserva de Hotéis",
            description:
                "Quartos da unidade Unidade Centro do Pousada Serra Azul em Gramado - RS.",
        });
    });

    it("uses a generic title when the unit is not public", async () => {
        getUnit.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.UNIT_NOT_FOUND,
                "Unidade não encontrada.",
            ),
        );

        await expect(generateMetadata(buildProps())).resolves.toEqual({
            title: "Unidade não encontrada | Reserva de Hotéis",
        });
    });
});
