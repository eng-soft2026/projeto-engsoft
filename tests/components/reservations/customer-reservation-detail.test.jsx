import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { CustomerReservationDetail } from "../../../src/modules/reservations/components/customer-reservation-detail.jsx";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

const NOW = new Date("2026-12-06T15:00:00.000Z");

const AMOUNTS = Object.freeze({
    subtotalAmount: "1200.00",
    discountAmount: "0.00",
    grossAmount: "1200.00",
    serviceFee: "120.00",
    platformCommission: "120.00",
});

function buildDetail(overrides) {
    return {
        id: "reservation-1",
        code: "ABCD2345",
        status: RESERVATION_STATUSES.CONFIRMED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        holdExpiresAt: null,
        totals: { ...AMOUNTS, totalAmount: "1320.00" },
        rooms: [
            {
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
                        birthDate: "1990-01-01",
                    },
                ],
            },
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

describe("CustomerReservationDetail", () => {
    it("shows the stay, rooms, guests and amounts in BRL", () => {
        render(
            <CustomerReservationDetail
                reservation={buildDetail({})}
                now={NOW}
            />,
        );

        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "Pousada Serra Azul",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Unidade Centro · Código ABCD2345"),
        ).toBeInTheDocument();
        expect(screen.getByText("Confirmada")).toBeInTheDocument();
        expect(
            screen.getByText("10/12/2026 a partir das 14:00"),
        ).toBeInTheDocument();
        expect(screen.getByText("12/12/2026 até as 12:00")).toBeInTheDocument();
        const room = screen
            .getByRole("heading", { name: "Quarto 101 · Standard" })
            .closest("li");
        expect(room).toHaveTextContent("2 noites · R$ 600,00 por noite");
        expect(within(room).getByText("Ana Souza")).toBeInTheDocument();
        expect(within(room).getByText("R$ 120,00")).toBeInTheDocument();
        expect(within(room).queryByText("Desconto")).not.toBeInTheDocument();
        expect(screen.getAllByText("R$ 1.320,00")).toHaveLength(2);
        expect(
            screen.getByRole("link", { name: "Minhas reservas" }),
        ).toHaveAttribute("href", "/reservations?tab=upcoming");
    });

    it("tells when a room has no guests", () => {
        const reservation = buildDetail({});
        reservation.rooms[0].guests = [];

        render(
            <CustomerReservationDetail reservation={reservation} now={NOW} />,
        );

        expect(
            screen.getByText("Nenhum hóspede informado."),
        ).toBeInTheDocument();
    });

    it("still shows a reservation whose unit can no longer be loaded", () => {
        const reservation = buildDetail({
            unit: null,
            hotel: null,
            cancellationPolicy: null,
        });

        render(
            <CustomerReservationDetail reservation={reservation} now={NOW} />,
        );

        expect(
            screen.getByRole("heading", { level: 1, name: "Reserva" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Código ABCD2345")).toBeInTheDocument();
        expect(screen.getByText("10/12/2026")).toBeInTheDocument();
        expect(screen.getByText("12/12/2026")).toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Política de cancelamento" }),
        ).not.toBeInTheDocument();
    });

    it("shows a discount when there is one", () => {
        const reservation = buildDetail({
            totals: {
                ...AMOUNTS,
                discountAmount: "100.00",
                totalAmount: "1220.00",
            },
        });

        render(
            <CustomerReservationDetail reservation={reservation} now={NOW} />,
        );

        expect(screen.getByText("- R$ 100,00")).toBeInTheDocument();
    });

    it("shows the refund deadline of an active reservation (RN039)", () => {
        render(
            <CustomerReservationDetail
                reservation={buildDetail({})}
                now={NOW}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "Política de cancelamento" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText(/reembolso integral até 09\/12\/2026, 14:00/),
        ).toBeInTheDocument();
    });

    it("says when the refund deadline already passed", () => {
        const reservation = buildDetail({
            cancellationPolicy: {
                refundDeadline: "2026-12-05T17:00:00.000Z",
                isRefundable: false,
            },
        });

        render(
            <CustomerReservationDetail reservation={reservation} now={NOW} />,
        );

        expect(
            screen.getByText(/terminou em 05\/12\/2026, 14:00/),
        ).toBeInTheDocument();
    });

    it.each([
        ["cancelled", { status: RESERVATION_STATUSES.CANCELLED }, "Cancelada"],
        ["completed", { status: RESERVATION_STATUSES.COMPLETED }, "Concluída"],
        [
            "with an expired hold",
            {
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                holdExpiresAt: "2026-12-06T14:00:00.000Z",
            },
            "Pagamento expirado",
        ],
    ])("hides the policy of a reservation %s", (_label, overrides, label) => {
        render(
            <CustomerReservationDetail
                reservation={buildDetail(overrides)}
                now={NOW}
            />,
        );

        expect(screen.getByText(label)).toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Política de cancelamento" }),
        ).not.toBeInTheDocument();
    });

    it("offers room cancellation and change before the 24-hour deadline (RN041, RN044)", () => {
        render(
            <CustomerReservationDetail
                reservation={buildDetail({})}
                now={NOW}
            />,
        );

        expect(
            screen.getByRole("button", { name: "Cancelar quarto" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Alterar reserva" }),
        ).toBeInTheDocument();
    });

    it("keeps room cancellation but hides the change within 24 hours", () => {
        render(
            <CustomerReservationDetail
                reservation={buildDetail({})}
                now={new Date("2026-12-10T00:00:00.000Z")}
            />,
        );

        expect(
            screen.getByRole("button", { name: "Cancelar quarto" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Alterar reserva" }),
        ).not.toBeInTheDocument();
    });

    it("hides the actions of a cancelled reservation", () => {
        const reservation = buildDetail({
            status: RESERVATION_STATUSES.CANCELLED,
        });
        reservation.rooms[0].status = "CANCELLED";

        render(
            <CustomerReservationDetail reservation={reservation} now={NOW} />,
        );

        expect(
            screen.queryByRole("button", { name: "Cancelar quarto" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("heading", { name: "Alterar reserva" }),
        ).not.toBeInTheDocument();
    });

    it("offers the review form only on completed rooms not yet reviewed (RN079)", () => {
        const reservation = buildDetail({
            status: RESERVATION_STATUSES.COMPLETED,
        });
        reservation.rooms = [
            { ...reservation.rooms[0], status: "COMPLETED", review: null },
            {
                ...reservation.rooms[0],
                id: "reservation-room-2",
                roomNumber: "102",
                status: "COMPLETED",
                review: { id: "review-1" },
            },
            {
                ...reservation.rooms[0],
                id: "reservation-room-3",
                roomNumber: "103",
                status: "CANCELLED",
                review: null,
            },
        ];

        render(
            <CustomerReservationDetail
                reservation={reservation}
                now={NOW}
                mediaLimits={{
                    maxImageBytes: 1024,
                    maxVideoBytes: 2048,
                    maxReviewVideoSeconds: 10,
                }}
            />,
        );

        const findRoom = (number) =>
            screen
                .getByRole("heading", { name: `Quarto ${number} · Standard` })
                .closest("li");
        expect(
            within(findRoom("101")).getByRole("button", {
                name: "Avaliar estadia",
            }),
        ).toBeInTheDocument();
        expect(
            within(findRoom("102")).getByText("Avaliada"),
        ).toBeInTheDocument();
        expect(
            within(findRoom("102")).queryByRole("button", {
                name: "Avaliar estadia",
            }),
        ).not.toBeInTheDocument();
        expect(
            within(findRoom("103")).queryByRole("button", {
                name: "Avaliar estadia",
            }),
        ).not.toBeInTheDocument();
    });
});
