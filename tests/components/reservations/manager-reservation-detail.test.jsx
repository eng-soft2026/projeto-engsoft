import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { ManagerReservationDetail } from "../../../src/modules/reservations/components/manager-reservation-detail.jsx";

const NOW = new Date("2026-12-06T15:00:00.000Z");

const AMOUNTS = Object.freeze({
    subtotalAmount: "1200.00",
    discountAmount: "0.00",
    grossAmount: "1200.00",
    serviceFee: "120.00",
    platformCommission: "120.00",
});

function buildRoom(overrides) {
    return {
        id: "reservation-room-1",
        roomId: "room-1",
        roomNumber: "101",
        roomTypeName: "Standard",
        unitName: "Unidade Centro",
        status: "CONFIRMED",
        basePrice: "600.00",
        ...AMOUNTS,
        totalPrice: "1320.00",
        nights: [
            {
                stayDate: "2026-12-10",
                appliedPrice: "600.00",
                priceSource: "ROOM",
            },
            {
                stayDate: "2026-12-11",
                appliedPrice: "600.00",
                priceSource: "ROOM",
            },
        ],
        guests: [
            {
                id: "guest-1",
                fullName: "Ana Souza",
                birthDate: "1990-01-15",
            },
        ],
        ...overrides,
    };
}

function buildDetail(overrides) {
    return {
        id: "reservation-1",
        code: "ABCD2345",
        status: RESERVATION_STATUSES.PARTIALLY_CANCELLED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        holdExpiresAt: null,
        totals: { ...AMOUNTS, totalAmount: "2640.00" },
        rooms: [
            buildRoom(),
            buildRoom({
                id: "reservation-room-2",
                roomNumber: "102",
                roomTypeName: "Luxo",
                status: "CANCELLED",
                guests: [],
            }),
        ],
        unit: {
            id: "unit-1",
            name: "Unidade Centro",
            checkInTime: "14:00",
            checkOutTime: "12:00",
        },
        hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
        cancellationPolicy: {
            refundDeadline: "2026-12-09T17:00:00.000Z",
            isRefundable: true,
        },
        createdAt: "2026-12-01T12:00:00.000Z",
        ...overrides,
    };
}

describe("ManagerReservationDetail", () => {
    it("shows the reservation header, stay and back link", () => {
        render(
            <ManagerReservationDetail reservation={buildDetail()} now={NOW} />,
        );

        expect(
            screen.getByRole("heading", { name: "Reserva ABCD2345" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Pousada Serra Azul · Unidade Centro"),
        ).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Reservas" })).toHaveAttribute(
            "href",
            "/manager/reservations",
        );
        expect(
            screen.getByText("10/12/2026 a partir das 14:00"),
        ).toBeInTheDocument();
        expect(screen.getByText("12/12/2026 até as 12:00")).toBeInTheDocument();
    });

    it("lists every room with its status, guests and amounts", () => {
        render(
            <ManagerReservationDetail reservation={buildDetail()} now={NOW} />,
        );

        const [firstRoom, secondRoom] = screen
            .getAllByRole("heading", { level: 3 })
            .map((heading) => heading.closest("li"));
        expect(
            within(firstRoom).getByText("Quarto 101 · Standard"),
        ).toBeInTheDocument();
        expect(within(firstRoom).getByText("Confirmado")).toBeInTheDocument();
        expect(within(firstRoom).getByText(/Ana Souza/)).toHaveTextContent(
            "Ana Souza · nascimento em 15/01/1990",
        );
        expect(
            within(firstRoom).getByText("Total do quarto"),
        ).toBeInTheDocument();
        expect(
            within(secondRoom).getByText("Quarto 102 · Luxo"),
        ).toBeInTheDocument();
        expect(within(secondRoom).getByText("Cancelado")).toBeInTheDocument();
        expect(
            within(secondRoom).getByText("Nenhum hóspede informado."),
        ).toBeInTheDocument();
    });

    it("shows the payment status, booking date and reservation total", () => {
        render(
            <ManagerReservationDetail reservation={buildDetail()} now={NOW} />,
        );

        const payment = screen
            .getByRole("heading", { name: "Pagamento" })
            .closest("section");
        expect(
            within(payment).getByText("Parcialmente cancelada"),
        ).toBeInTheDocument();
        expect(
            within(payment).getByText("01/12/2026, 09:00"),
        ).toBeInTheDocument();
        expect(
            within(payment).getByText("Total da reserva"),
        ).toBeInTheDocument();
        expect(within(payment).getByText(/2\.640,00/)).toBeInTheDocument();
    });

    it("labels an expired hold as an expired payment", () => {
        render(
            <ManagerReservationDetail
                reservation={buildDetail({
                    status: RESERVATION_STATUSES.PENDING_PAYMENT,
                    holdExpiresAt: "2026-12-06T14:00:00.000Z",
                })}
                now={NOW}
            />,
        );

        expect(screen.getAllByText("Pagamento expirado")).toHaveLength(2);
    });
});
