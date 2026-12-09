import { beforeEach, describe, expect, it, vi } from "vitest";
import ReservationConfirmationPage from "../../../src/app/(customer)/reservations/[id]/confirmation/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ERROR_CODES, NotFoundError } from "../../../src/lib/errors.js";
import { ReservationConfirmation } from "../../../src/modules/payments/components/reservation-confirmation.jsx";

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
    reservationService: { getReservation },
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

function renderPage({ id = RESERVATION_ID, query = {} } = {}) {
    return ReservationConfirmationPage({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve(query),
    });
}

describe("ReservationConfirmationPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(CUSTOMER);
        getReservation.mockResolvedValue(RESERVATION);
    });

    it("loads the reservation of the signed-in customer from the server", async () => {
        const page = await renderPage();

        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.CUSTOMER]);
        expect(getReservation).toHaveBeenCalledWith(CUSTOMER, RESERVATION_ID);
        const props = findElementByType(page, ReservationConfirmation).props;
        expect(props.reservation).toBe(RESERVATION);
        expect(props.redirectStatus).toBeNull();
        expect(Number.isNaN(Date.parse(props.now))).toBe(false);
    });

    it("passes the Stripe redirect status it knows", async () => {
        const page = await renderPage({
            query: { redirect_status: "failed", payment_intent: "pi_fake" },
        });

        expect(
            findElementByType(page, ReservationConfirmation).props
                .redirectStatus,
        ).toBe("failed");
    });

    it("ignores an unknown redirect status", async () => {
        const page = await renderPage({
            query: { redirect_status: "anything" },
        });

        expect(
            findElementByType(page, ReservationConfirmation).props
                .redirectStatus,
        ).toBeNull();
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
        await expect(renderPage({ id: "not-a-uuid" })).rejects.toThrow(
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
