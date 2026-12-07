import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerReservationPage from "../../../src/app/(manager)/manager/reservations/[id]/page.jsx";
import ManagerReservationsPage, {
    metadata,
} from "../../../src/app/(manager)/manager/reservations/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ERROR_CODES, NotFoundError } from "../../../src/lib/errors.js";
import { ManagerReservationDetail } from "../../../src/modules/reservations/components/manager-reservation-detail.jsx";
import { ManagerReservationsContent } from "../../../src/modules/reservations/components/manager-reservations-content.jsx";

const { requirePageRole, notFound, getReservation } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
    getReservation: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/reservation-service.js", () => ({
    reservationService: { getReservation, listHotelReservations: vi.fn() },
}));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: { listUnits: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const RESERVATION_ID = "5b0c2a9e-4f1d-4c3a-9b8e-1f2d3c4b5a69";
const RESERVATION = Object.freeze({ id: RESERVATION_ID });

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

describe("ManagerReservationsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(MANAGER);
    });

    it("requires a manager and passes the parsed query to the content", async () => {
        const page = await ManagerReservationsPage({
            searchParams: Promise.resolve({
                hotelId: HOTEL_ID,
                unitId: "invalid",
                status: "CONFIRMED",
                page: "2",
            }),
        });

        expect(metadata.title).toBe("Reservas | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        expect(
            findElementByType(page, ManagerReservationsContent).props,
        ).toEqual({
            manager: MANAGER,
            query: {
                filters: { hotelId: HOTEL_ID, status: "CONFIRMED" },
                page: 2,
                pageSize: 20,
                periodError: undefined,
            },
        });
    });
});

describe("ManagerReservationPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(MANAGER);
        getReservation.mockResolvedValue(RESERVATION);
    });

    function renderPage(id = RESERVATION_ID) {
        return ManagerReservationPage({ params: Promise.resolve({ id }) });
    }

    it("loads the reservation as the signed-in manager", async () => {
        const page = await renderPage();

        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        expect(getReservation).toHaveBeenCalledWith(MANAGER, RESERVATION_ID);
        expect(
            findElementByType(page, ManagerReservationDetail).props.reservation,
        ).toBe(RESERVATION);
    });

    it("answers 404 for a reservation of a hotel the manager does not manage", async () => {
        getReservation.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.RESERVATION_NOT_FOUND,
                "Reserva não encontrada.",
            ),
        );

        await expect(renderPage()).rejects.toThrow("NEXT_NOT_FOUND");
        expect(notFound).toHaveBeenCalled();
    });

    it("answers 404 for an invalid id without loading", async () => {
        await expect(renderPage("not-a-uuid")).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        expect(getReservation).not.toHaveBeenCalled();
    });

    it("rethrows other errors", async () => {
        getReservation.mockRejectedValue(new Error("database down"));

        await expect(renderPage()).rejects.toThrow("database down");
        expect(notFound).not.toHaveBeenCalled();
    });
});
