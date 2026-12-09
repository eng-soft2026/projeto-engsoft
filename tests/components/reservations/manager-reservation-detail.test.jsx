import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    ManagerReservationDetail,
    describeManagerCancellation,
} from "../../../src/modules/reservations/components/manager-reservation-detail.jsx";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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

    it("lets the manager cancel an active room up to 48 hours before check-in (RN040)", () => {
        render(
            <ManagerReservationDetail reservation={buildDetail()} now={NOW} />,
        );

        const buttons = screen.getAllByRole("button", {
            name: "Cancelar quarto",
        });
        expect(buttons).toHaveLength(1);
        expect(buttons[0]).toBeEnabled();
        expect(
            screen.queryByText(/só pode cancelar até 48 horas/),
        ).not.toBeInTheDocument();
    });

    it("disables the cancellation inside the 48-hour window", () => {
        render(
            <ManagerReservationDetail
                reservation={buildDetail()}
                now={new Date("2026-12-08T17:00:01.000Z")}
            />,
        );

        expect(
            screen.getByRole("button", { name: "Cancelar quarto" }),
        ).toBeDisabled();
        expect(
            screen.getByText(
                "O gestor só pode cancelar até 48 horas antes do check-in.",
            ),
        ).toBeInTheDocument();
    });

    it("enables no-show after check-in and completion after check-out", () => {
        const { rerender } = render(
            <ManagerReservationDetail reservation={buildDetail()} now={NOW} />,
        );

        expect(
            screen.getByRole("button", { name: "Registrar no-show" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("button", { name: "Concluir estadia" }),
        ).toBeDisabled();

        rerender(
            <ManagerReservationDetail
                reservation={buildDetail()}
                now={new Date("2026-12-10T17:00:00.000Z")}
            />,
        );
        expect(
            screen.getByRole("button", { name: "Registrar no-show" }),
        ).toBeEnabled();
        expect(
            screen.getByRole("button", { name: "Concluir estadia" }),
        ).toBeDisabled();

        rerender(
            <ManagerReservationDetail
                reservation={buildDetail()}
                now={new Date("2026-12-12T15:00:00.000Z")}
            />,
        );
        expect(
            screen.getByRole("button", { name: "Concluir estadia" }),
        ).toBeEnabled();
    });

    it("hides the actions of a finished reservation", () => {
        render(
            <ManagerReservationDetail
                reservation={buildDetail({
                    status: RESERVATION_STATUSES.COMPLETED,
                    rooms: [buildRoom({ status: "COMPLETED" })],
                })}
                now={NOW}
            />,
        );

        expect(
            screen.queryByRole("button", { name: "Cancelar quarto" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Registrar no-show" }),
        ).not.toBeInTheDocument();
    });

    it("falls back when the hotel and unit are missing", () => {
        render(
            <ManagerReservationDetail
                reservation={buildDetail({ hotel: null, unit: null })}
                now={NOW}
            />,
        );

        expect(screen.getByText("Hotel indisponível")).toBeInTheDocument();
    });

    it("describes the refund of the manager cancellation", () => {
        expect(describeManagerCancellation(buildRoom())).toBe(
            "O cliente receberá o reembolso integral de R$ 1.320,00.",
        );
        expect(
            describeManagerCancellation(
                buildRoom({ status: "PENDING_PAYMENT" }),
            ),
        ).toBe(
            "Este quarto ainda não foi pago, então não há valor a reembolsar.",
        );
    });
});
