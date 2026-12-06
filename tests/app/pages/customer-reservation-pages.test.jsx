import { beforeEach, describe, expect, it, vi } from "vitest";
import CustomerReservationPage from "../../../src/app/(customer)/reservations/[id]/page.jsx";
import CustomerReservationsPage from "../../../src/app/(customer)/reservations/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ERROR_CODES, NotFoundError } from "../../../src/lib/errors.js";
import { CustomerReservationDetail } from "../../../src/modules/reservations/components/customer-reservation-detail.jsx";
import {
    CustomerReservationList,
    ReservationTabsNav,
} from "../../../src/modules/reservations/components/customer-reservation-list.jsx";

const { requirePageRole, notFound, getReservation, listCustomerReservations } =
    vi.hoisted(() => ({
        requirePageRole: vi.fn(),
        notFound: vi.fn(() => {
            throw new Error("NEXT_NOT_FOUND");
        }),
        getReservation: vi.fn(),
        listCustomerReservations: vi.fn(),
    }));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/reservation-service.js", () => ({
    reservationService: { getReservation, listCustomerReservations },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: USER_ROLES.CUSTOMER });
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

describe("CustomerReservationsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(CUSTOMER);
        listCustomerReservations.mockResolvedValue({
            items: [RESERVATION],
            page: 2,
            pageSize: 20,
            total: 21,
        });
    });

    it("lists the customer reservations of the tab and page in the URL", async () => {
        const page = await CustomerReservationsPage({
            searchParams: Promise.resolve({ tab: "past", page: "2" }),
        });

        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.CUSTOMER]);
        expect(listCustomerReservations).toHaveBeenCalledWith(CUSTOMER, {
            tab: "past",
            page: 2,
            pageSize: 20,
        });
        expect(findElementByType(page, ReservationTabsNav).props.tab).toBe(
            "past",
        );
        expect(
            findElementByType(page, CustomerReservationList).props,
        ).toMatchObject({ items: [RESERVATION], tab: "past", total: 21 });
    });

    it("falls back to the upcoming tab", async () => {
        await CustomerReservationsPage({
            searchParams: Promise.resolve({ tab: "everything" }),
        });

        expect(listCustomerReservations).toHaveBeenCalledWith(CUSTOMER, {
            tab: "upcoming",
            page: 1,
            pageSize: 20,
        });
    });
});

describe("CustomerReservationPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(CUSTOMER);
        getReservation.mockResolvedValue(RESERVATION);
    });

    function renderPage(id = RESERVATION_ID) {
        return CustomerReservationPage({ params: Promise.resolve({ id }) });
    }

    it("loads the reservation as the signed-in customer", async () => {
        const page = await renderPage();

        expect(getReservation).toHaveBeenCalledWith(CUSTOMER, RESERVATION_ID);
        expect(
            findElementByType(page, CustomerReservationDetail).props
                .reservation,
        ).toBe(RESERVATION);
    });

    it("answers 404 for a reservation of another customer", async () => {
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
