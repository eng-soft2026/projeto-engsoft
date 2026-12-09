import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { logger } from "../../../src/lib/logger.js";
import {
    MANAGER_PROMOTIONS_ERROR_MESSAGE,
    ManagerPromotionsContent,
    NOT_OPERABLE_HOTEL_MESSAGE,
    buildTargetGroups,
    resolveSelectedHotel,
} from "../../../src/modules/promotions/components/manager-promotions-content.jsx";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));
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

const TODAY = "2027-01-10";
const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    name: "Pousada Serra Azul",
    status: "PUBLISHED",
});
const OTHER_HOTEL = Object.freeze({
    id: "22222222-2222-4222-8222-222222222222",
    name: "Hotel Mar Aberto",
    status: "BLOCKED",
});
const UNIT = Object.freeze({
    id: "unit-1",
    name: "Unidade Centro",
    isActive: true,
});
const ROOM_TYPE = Object.freeze({
    id: "type-1",
    name: "Standard",
    isActive: false,
});
const ROOM = Object.freeze({
    id: "room-1",
    number: "101",
    unitId: UNIT.id,
    isActive: true,
});

function buildPromotion(overrides = {}) {
    return {
        id: "promotion-1",
        hotelId: HOTEL.id,
        name: "Verão",
        discountType: "FIXED_AMOUNT",
        discountValue: "30.00",
        validFrom: "2027-01-01",
        validUntil: "2027-02-28",
        stayFrom: "2027-01-15",
        stayUntil: "2027-03-15",
        minimumNights: 1,
        minimumSubtotalAmount: null,
        usageLimit: null,
        usageCount: 0,
        isActive: true,
        status: "ACTIVE",
        targets: [{ type: "HOTEL", id: HOTEL.id, name: HOTEL.name }],
        ...overrides,
    };
}

function createServices({
    hotels = [HOTEL, OTHER_HOTEL],
    items = [],
    total,
} = {}) {
    return {
        hotelService: {
            listManagedHotels: vi.fn().mockResolvedValue({ items: hotels }),
        },
        promotionService: {
            listPromotions: vi.fn().mockResolvedValue({
                items,
                page: 1,
                pageSize: 10,
                total: total ?? items.length,
            }),
        },
        unitService: {
            listUnits: vi.fn().mockResolvedValue({ items: [UNIT] }),
        },
        roomTypeService: {
            listRoomTypes: vi.fn().mockResolvedValue({ items: [ROOM_TYPE] }),
        },
        roomService: {
            listRooms: vi.fn().mockResolvedValue({ items: [ROOM] }),
        },
    };
}

async function renderContent({ query = { page: 1, pageSize: 10 }, services }) {
    render(
        await ManagerPromotionsContent({
            manager: MANAGER,
            query,
            today: TODAY,
            ...services,
        }),
    );
}

describe("manager promotions helpers", () => {
    it("uses the requested hotel or the first one", () => {
        const hotels = [HOTEL, OTHER_HOTEL];

        expect(resolveSelectedHotel(OTHER_HOTEL.id, hotels)).toBe(OTHER_HOTEL);
        expect(resolveSelectedHotel(undefined, hotels)).toBe(HOTEL);
    });

    it("groups the hotel resources as targets", () => {
        expect(
            buildTargetGroups({
                hotel: HOTEL,
                units: [UNIT],
                roomTypes: [ROOM_TYPE],
                rooms: [ROOM],
            }),
        ).toEqual([
            {
                type: "HOTEL",
                options: [{ id: HOTEL.id, label: "Pousada Serra Azul" }],
            },
            {
                type: "UNIT",
                options: [{ id: UNIT.id, label: "Unidade Centro" }],
            },
            {
                type: "ROOM_TYPE",
                options: [{ id: ROOM_TYPE.id, label: "Standard (inativo)" }],
            },
            {
                type: "ROOM",
                options: [
                    { id: ROOM.id, label: "Quarto 101 · Unidade Centro" },
                ],
            },
        ]);
    });
});

describe("ManagerPromotionsContent", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("asks to create a hotel when the manager has none", async () => {
        const services = createServices({ hotels: [] });

        await renderContent({ services });

        expect(screen.getByText("Nenhum hotel cadastrado")).toBeInTheDocument();
        expect(services.promotionService.listPromotions).not.toHaveBeenCalled();
    });

    it("lists the promotions of the first hotel by default", async () => {
        const services = createServices({ items: [buildPromotion()] });

        await renderContent({ services });

        expect(services.promotionService.listPromotions).toHaveBeenCalledWith(
            MANAGER,
            {
                hotelId: HOTEL.id,
                page: 1,
                pageSize: 10,
            },
        );
        expect(services.roomService.listRooms).toHaveBeenCalledWith(
            MANAGER,
            UNIT.id,
            { page: 1, pageSize: 100 },
        );
        expect(screen.getByRole("combobox", { name: "Hotel" })).toHaveValue(
            HOTEL.id,
        );
        expect(screen.getByText("R$ 30,00 por diária")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Nova promoção" }),
        ).toBeInTheDocument();
    });

    it("paginates within the requested hotel and warns when it is not operable", async () => {
        const services = createServices({
            items: [buildPromotion({ hotelId: OTHER_HOTEL.id })],
            total: 25,
        });

        await renderContent({
            query: { hotelId: OTHER_HOTEL.id, page: 1, pageSize: 10 },
            services,
        });

        expect(
            screen.getByText(NOT_OPERABLE_HOTEL_MESSAGE),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Nova promoção" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute(
            "href",
            `/manager/promotions?hotelId=${OTHER_HOTEL.id}&page=2`,
        );
    });

    it("logs and shows an error when loading fails", async () => {
        const services = createServices();
        services.promotionService.listPromotions.mockRejectedValue(
            new Error("database down"),
        );
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

        await renderContent({ services });

        expect(screen.getByRole("alert")).toHaveTextContent(
            MANAGER_PROMOTIONS_ERROR_MESSAGE,
        );
        expect(errorSpy).toHaveBeenCalledWith(
            "Manager promotions failed to load",
            expect.any(Object),
        );
    });
});
