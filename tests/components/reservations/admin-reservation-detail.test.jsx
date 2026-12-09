import { render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    PAYMENT_STATUSES,
    REFUND_STATUSES,
} from "../../../src/constants/payment.js";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { apiFetch } from "../../../src/lib/api-client.js";
import { AdminReservationDetail } from "../../../src/modules/reservations/components/admin-reservation-detail.jsx";
import { generateCpf } from "../../helpers/factories/user-factory.js";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const NOW = new Date("2026-12-06T15:00:00.000Z");

const AMOUNTS = Object.freeze({
    subtotalAmount: "1200.00",
    discountAmount: "0.00",
    grossAmount: "1200.00",
    serviceFee: "120.00",
    platformCommission: "120.00",
});

const CUSTOMER = Object.freeze({
    id: "customer-1",
    name: "Bruno Lima",
    email: "bruno@example.com",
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
            { stayDate: "2026-12-10", appliedPrice: "600.00" },
            { stayDate: "2026-12-11", appliedPrice: "600.00" },
        ],
        guests: [
            { id: "guest-1", fullName: "Ana Souza", birthDate: "1990-01-15" },
        ],
        review: null,
        ...overrides,
    };
}

function buildReservation(overrides) {
    return {
        id: "reservation-1",
        code: "ABCD2345",
        status: RESERVATION_STATUSES.CONFIRMED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        holdExpiresAt: null,
        totals: { ...AMOUNTS, totalAmount: "1320.00" },
        rooms: [buildRoom()],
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

function buildRefund(overrides) {
    return {
        id: "refund-1",
        reservationRoomId: "reservation-room-1",
        roomNumber: "101",
        amount: "1320.00",
        status: REFUND_STATUSES.COMPLETED,
        createdAt: "2026-12-02T12:00:00.000Z",
        updatedAt: "2026-12-02T12:05:00.000Z",
        ...overrides,
    };
}

function buildPayment(overrides) {
    return {
        id: "payment-1",
        method: "CREDIT_CARD",
        status: PAYMENT_STATUSES.PAID,
        amount: "1320.00",
        installments: 3,
        createdAt: "2026-12-01T12:01:00.000Z",
        updatedAt: "2026-12-01T12:02:00.000Z",
        refunds: [],
        ...overrides,
    };
}

function renderDetail({
    reservation = buildReservation(),
    payments = [buildPayment()],
} = {}) {
    return renderWithUser(
        <AdminReservationDetail
            reservation={reservation}
            customer={CUSTOMER}
            payments={payments}
            now={NOW}
        />,
    );
}

describe("AdminReservationDetail", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the customer, stay, rooms and BRL amounts from strings", () => {
        renderDetail();

        expect(
            screen.getByRole("heading", { name: "Reserva ABCD2345" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
        expect(screen.getByText("bruno@example.com")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Reservas" })).toHaveAttribute(
            "href",
            "/admin/reservations",
        );
        expect(
            screen.getByText("Cartão de crédito · R$ 1.320,00 3x"),
        ).toBeInTheDocument();
    });

    it.each([
        [PAYMENT_STATUSES.PENDING, "Pendente"],
        [PAYMENT_STATUSES.PAID, "Pago"],
        [PAYMENT_STATUSES.FAILED, "Recusado"],
        [PAYMENT_STATUSES.CANCELLED, "Cancelado"],
    ])("renders a %s payment as %s", (status, label) => {
        renderDetail({ payments: [buildPayment({ status })] });

        expect(screen.getByText(label)).toBeInTheDocument();
    });

    it.each([
        [REFUND_STATUSES.REQUESTED, "Solicitado"],
        [REFUND_STATUSES.PROCESSING, "Em processamento"],
        [REFUND_STATUSES.COMPLETED, "Concluído"],
        [REFUND_STATUSES.FAILED, "Falhou"],
    ])("renders a %s refund as %s", (status, label) => {
        renderDetail({
            payments: [buildPayment({ refunds: [buildRefund({ status })] })],
        });

        const refunds = screen.getByRole("list", { name: "Reembolsos" });
        expect(within(refunds).getByText(label)).toBeInTheDocument();
        expect(
            within(refunds).getByText("Reembolso do quarto 101 · R$ 1.320,00"),
        ).toBeInTheDocument();
    });

    it("falls back when the hotel and unit are missing", () => {
        renderDetail({
            reservation: buildReservation({ hotel: null, unit: null }),
        });

        expect(screen.getByText(/^Hotel indisponível/)).toBeInTheDocument();
    });

    it("says when there is no payment", () => {
        renderDetail({ payments: [] });

        expect(
            screen.getByText("Nenhum pagamento registrado."),
        ).toBeInTheDocument();
    });

    it.each([
        RESERVATION_STATUSES.CANCELLED,
        RESERVATION_STATUSES.COMPLETED,
        RESERVATION_STATUSES.PENDING_PAYMENT,
    ])("does not offer the change of a %s reservation", (status) => {
        renderDetail({ reservation: buildReservation({ status }) });

        expect(
            screen.queryByRole("button", { name: "Alterar hóspedes" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByText(/Só reservas confirmadas ou parcialmente/),
        ).toBeInTheDocument();
    });

    it("requires a reason before changing the reservation (RN108)", async () => {
        const { user } = renderDetail();
        await user.click(
            screen.getByRole("button", { name: "Alterar hóspedes" }),
        );
        await user.type(screen.getByLabelText(/^CPF/), generateCpf());

        await user.click(
            screen.getByRole("button", { name: "Revisar alteração" }),
        );

        expect(
            await screen.findByText("Informe o motivo da alteração."),
        ).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("sends the reason to the admin route after confirmation", async () => {
        apiFetch.mockResolvedValue({ reservation: {}, change: {} });
        const { user } = renderDetail();
        await user.click(
            screen.getByRole("button", { name: "Alterar hóspedes" }),
        );
        await user.type(screen.getByLabelText(/^CPF/), generateCpf());
        await user.type(
            screen.getByLabelText(/^Motivo da alteração/),
            "  Pedido do cliente por telefone  ",
        );
        await user.click(
            screen.getByRole("button", { name: "Revisar alteração" }),
        );
        await screen.findByRole("dialog");

        await user.click(
            screen.getByRole("button", { name: "Confirmar alteração" }),
        );

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/admin/reservations/reservation-1",
                {
                    method: "PATCH",
                    body: {
                        guests: [expect.objectContaining({ roomId: "room-1" })],
                        reason: "Pedido do cliente por telefone",
                    },
                },
            );
        });
    });

    it("keeps the static render free of the reason field until a mode is picked", () => {
        render(
            <AdminReservationDetail
                reservation={buildReservation()}
                customer={null}
                payments={[]}
                now={NOW}
            />,
        );

        expect(screen.getByText("Cliente indisponível.")).toBeInTheDocument();
        expect(
            screen.queryByLabelText(/^Motivo da alteração/),
        ).not.toBeInTheDocument();
    });
});
