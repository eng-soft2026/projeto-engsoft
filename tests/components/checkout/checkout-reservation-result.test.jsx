import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    HOLD_EXPIRED_MESSAGE,
    HOLD_WARNING_MESSAGE,
} from "../../../src/modules/checkout/checkout-messages.js";
import { CheckoutReservationResult } from "../../../src/modules/checkout/components/checkout-reservation-result.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { apiFetch, loadStripeClient } = vi.hoisted(() => ({
    apiFetch: vi.fn(),
    loadStripeClient: vi.fn(),
}));

vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch,
}));
vi.mock("../../../src/modules/payments/stripe-client.js", () => ({
    loadStripeClient,
}));

const NOW = new Date("2027-03-10T15:00:00.000Z");
const FIFTEEN_MINUTES_MS = 15 * 60_000;

function buildReservation(overrides = {}) {
    return {
        id: "reservation-1",
        code: "RSV-0001",
        status: "PENDING_PAYMENT",
        checkIn: "2027-03-20",
        checkOut: "2027-03-22",
        holdExpiresAt: new Date(
            NOW.getTime() + FIFTEEN_MINUTES_MS,
        ).toISOString(),
        totals: { totalAmount: "550.00" },
        rooms: [
            {
                id: "item-1",
                roomNumber: "101",
                roomTypeName: "Standard",
                totalPrice: "550.00",
            },
        ],
        ...overrides,
    };
}

describe("CheckoutReservationResult", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("shows the countdown to the server deadline and the total", () => {
        renderWithUser(
            <CheckoutReservationResult reservation={buildReservation()} />,
        );

        expect(screen.getByRole("timer")).toHaveTextContent("15:00");
        expect(screen.getByText("Total a pagar")).toBeInTheDocument();
        expect(
            screen.queryByText(HOLD_WARNING_MESSAGE),
        ).not.toBeInTheDocument();
    });

    it("warns when two minutes are left", () => {
        renderWithUser(
            <CheckoutReservationResult reservation={buildReservation()} />,
        );

        act(() => {
            vi.advanceTimersByTime(FIFTEEN_MINUTES_MS - 2 * 60_000);
        });

        expect(screen.getByRole("timer")).toHaveTextContent("02:00");
        expect(screen.getByText(HOLD_WARNING_MESSAGE)).toBeInTheDocument();
    });

    it("blocks payment and links back to search when the hold expires", () => {
        renderWithUser(
            <CheckoutReservationResult reservation={buildReservation()} />,
        );

        act(() => {
            vi.advanceTimersByTime(FIFTEEN_MINUTES_MS);
        });

        expect(screen.getByText(HOLD_EXPIRED_MESSAGE)).toBeInTheDocument();
        expect(screen.queryByRole("timer")).not.toBeInTheDocument();
        expect(screen.queryByText("Total a pagar")).not.toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Voltar à busca" }),
        ).toHaveAttribute("href", "/search");
    });

    it("keeps the same deadline when rendered again", () => {
        const reservation = buildReservation();
        const { rerender } = renderWithUser(
            <CheckoutReservationResult reservation={reservation} />,
        );

        act(() => {
            vi.advanceTimersByTime(5 * 60_000);
        });
        rerender(
            <CheckoutReservationResult reservation={{ ...reservation }} />,
        );

        expect(screen.getByRole("timer")).toHaveTextContent("10:00");
    });

    it("shows only the total when the reservation has no hold deadline", () => {
        renderWithUser(
            <CheckoutReservationResult
                reservation={buildReservation({ holdExpiresAt: null })}
            />,
        );

        expect(screen.queryByRole("timer")).not.toBeInTheDocument();
        expect(screen.getByText("Total a pagar")).toBeInTheDocument();
    });

    it("keeps the countdown when the card is declined", async () => {
        vi.useRealTimers();
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(NOW);
        const declined = "Seu cartão foi recusado.";
        const paymentElement = { mount: vi.fn(), destroy: vi.fn() };
        const stripe = {
            elements: vi.fn(() => ({ create: () => paymentElement })),
            confirmPayment: vi.fn().mockResolvedValue({
                error: { type: "card_error", message: declined },
            }),
        };
        loadStripeClient.mockResolvedValue(stripe);
        apiFetch.mockResolvedValue({ clientSecret: "pi_fake_secret_fake" });
        const { user } = renderWithUser(
            <CheckoutReservationResult reservation={buildReservation()} />,
        );

        await user.click(
            screen.getByRole("button", { name: "Continuar para o pagamento" }),
        );
        await user.click(
            await screen.findByRole("button", { name: "Pagar R$ 550,00" }),
        );

        expect(await screen.findByText(declined)).toBeInTheDocument();
        expect(screen.getByRole("timer")).toHaveTextContent("15:00");
        expect(screen.getByText("Total a pagar")).toBeInTheDocument();
        expect(apiFetch).toHaveBeenCalledTimes(1);
        expect(apiFetch).toHaveBeenCalledWith("/api/payments/create-intent", {
            method: "POST",
            body: {
                reservationId: "reservation-1",
                method: "CREDIT_CARD",
                installments: 1,
            },
        });
    });
});
