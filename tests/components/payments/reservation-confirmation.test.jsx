import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReservationConfirmation } from "../../../src/modules/payments/components/reservation-confirmation.jsx";
import {
    CANCELLED_DESCRIPTION,
    CONFIRMATION_TITLES,
    CONFIRMED_DESCRIPTION,
    DECLINED_PAYMENT_DESCRIPTION,
    EXPIRED_DESCRIPTION,
    PENDING_DESCRIPTION,
    PENDING_TIMEOUT_DESCRIPTION,
} from "../../../src/modules/payments/payment-confirmation.js";

const RESERVATION_ID = "reservation-1";
const POLL_INTERVAL_MS = 2000;
const NOW = "2026-12-09T12:00:00.000Z";
const ACTIVE_HOLD = "2026-12-09T12:10:00.000Z";
const EXPIRED_HOLD = "2026-12-09T11:50:00.000Z";

function buildReservation(overrides = {}) {
    return {
        id: RESERVATION_ID,
        code: "RSV-0001",
        status: "PENDING_PAYMENT",
        checkIn: "2027-01-10",
        checkOut: "2027-01-12",
        holdExpiresAt: ACTIVE_HOLD,
        totals: {
            subtotalAmount: "1500.00",
            discountAmount: "0.00",
            serviceFee: "150.00",
            totalAmount: "1650.00",
        },
        unit: {
            id: "unit-1",
            name: "Centro",
            checkInTime: "14:00",
            checkOutTime: "12:00",
        },
        hotel: { id: "hotel-1", name: "Hotel Atlântico" },
        rooms: [],
        ...overrides,
    };
}

function renderConfirmation({
    reservation = buildReservation(),
    redirectStatus = null,
    fetchApi = vi.fn(),
    maxPolls = 30,
    getNow = () => new Date(Date.now()),
} = {}) {
    render(
        <ReservationConfirmation
            reservation={reservation}
            now={NOW}
            redirectStatus={redirectStatus}
            fetchApi={fetchApi}
            pollIntervalMs={POLL_INTERVAL_MS}
            maxPolls={maxPolls}
            getNow={getNow}
        />,
    );
    return { fetchApi };
}

async function advancePoll() {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    });
}

function getStatus() {
    return screen.getByRole("status");
}

describe("ReservationConfirmation", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(NOW));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("shows a reservation the server already confirmed without polling", async () => {
        const { fetchApi } = renderConfirmation({
            reservation: buildReservation({ status: "CONFIRMED" }),
        });

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.CONFIRMED);
        expect(getStatus()).toHaveTextContent(CONFIRMED_DESCRIPTION);
        expect(screen.getByText("Hotel Atlântico")).toBeInTheDocument();
        expect(screen.getByText("R$ 1.650,00")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Ver reserva" }),
        ).toHaveAttribute("href", `/reservations/${RESERVATION_ID}`);

        await advancePoll();
        expect(fetchApi).not.toHaveBeenCalled();
    });

    it("shows pending and only confirms after the server does", async () => {
        const fetchApi = vi
            .fn()
            .mockResolvedValueOnce(buildReservation())
            .mockResolvedValueOnce(buildReservation({ status: "CONFIRMED" }));
        renderConfirmation({ fetchApi, redirectStatus: "succeeded" });

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.PENDING);
        expect(getStatus()).toHaveTextContent(PENDING_DESCRIPTION);
        expect(getStatus()).not.toHaveTextContent(
            CONFIRMATION_TITLES.CONFIRMED,
        );
        expect(fetchApi).not.toHaveBeenCalled();

        await advancePoll();
        expect(fetchApi).toHaveBeenCalledTimes(1);
        expect(fetchApi).toHaveBeenCalledWith(
            `/api/reservations/${RESERVATION_ID}`,
        );
        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.PENDING);

        await advancePoll();
        expect(fetchApi).toHaveBeenCalledTimes(2);
        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.CONFIRMED);

        await advancePoll();
        expect(fetchApi).toHaveBeenCalledTimes(2);
    });

    it("keeps polling while the server is unreachable", async () => {
        const fetchApi = vi
            .fn()
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValueOnce(buildReservation({ status: "CONFIRMED" }));
        renderConfirmation({ fetchApi });

        await advancePoll();
        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.PENDING);

        await advancePoll();
        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.CONFIRMED);
    });

    it("stops polling after the limit and says the confirmation is late", async () => {
        const fetchApi = vi.fn().mockResolvedValue(buildReservation());
        renderConfirmation({ fetchApi, maxPolls: 2 });

        await advancePoll();
        await advancePoll();
        await advancePoll();

        expect(fetchApi).toHaveBeenCalledTimes(2);
        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.PENDING);
        expect(getStatus()).toHaveTextContent(PENDING_TIMEOUT_DESCRIPTION);
    });

    it("reports the payment declined by Stripe without polling", async () => {
        const { fetchApi } = renderConfirmation({ redirectStatus: "failed" });

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.DECLINED);
        expect(getStatus()).toHaveTextContent(DECLINED_PAYMENT_DESCRIPTION);

        await advancePoll();
        expect(fetchApi).not.toHaveBeenCalled();
    });

    it("reports an expired hold", () => {
        renderConfirmation({
            reservation: buildReservation({ holdExpiresAt: EXPIRED_HOLD }),
        });

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.DECLINED);
        expect(getStatus()).toHaveTextContent(EXPIRED_DESCRIPTION);
    });

    it("reports a hold that expires while waiting", async () => {
        const fetchApi = vi.fn().mockResolvedValue(buildReservation());
        renderConfirmation({
            fetchApi,
            getNow: () => new Date("2026-12-09T12:11:00.000Z"),
        });

        await advancePoll();

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.DECLINED);
        expect(getStatus()).toHaveTextContent(EXPIRED_DESCRIPTION);

        await advancePoll();
        expect(fetchApi).toHaveBeenCalledTimes(1);
    });

    it("reports a cancelled reservation", () => {
        renderConfirmation({
            reservation: buildReservation({ status: "CANCELLED" }),
        });

        expect(getStatus()).toHaveTextContent(CONFIRMATION_TITLES.DECLINED);
        expect(getStatus()).toHaveTextContent(CANCELLED_DESCRIPTION);
    });
});
