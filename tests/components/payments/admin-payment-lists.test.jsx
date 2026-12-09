import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    PAYMENT_STATUSES,
    REFUND_STATUSES,
} from "../../../src/constants/payment.js";
import { AdminPaymentList } from "../../../src/modules/payments/components/admin-payment-list.jsx";
import {
    AdminRefundList,
    REFUND_FAILURE_HINT,
} from "../../../src/modules/payments/components/admin-refund-list.jsx";

function buildPayment(overrides) {
    return {
        id: "payment-1",
        method: "PIX",
        status: PAYMENT_STATUSES.PAID,
        amount: "1320.00",
        installments: 1,
        refundCount: 0,
        reservation: { id: "reservation-1", code: "ABCD2345", status: "X" },
        createdAt: "2026-12-01T12:00:00.000Z",
        updatedAt: "2026-12-01T12:05:00.000Z",
        ...overrides,
    };
}

function buildRefund(overrides) {
    return {
        id: "refund-1",
        paymentId: "payment-1",
        paymentMethod: "CREDIT_CARD",
        reservationRoomId: "reservation-room-1",
        amount: "660.50",
        status: REFUND_STATUSES.COMPLETED,
        roomNumber: "101",
        unitName: "Unidade Centro",
        hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
        reservation: { id: "reservation-1", code: "ABCD2345" },
        createdAt: "2026-12-02T12:00:00.000Z",
        updatedAt: "2026-12-02T12:05:00.000Z",
        ...overrides,
    };
}

describe("AdminPaymentList", () => {
    it.each([
        [PAYMENT_STATUSES.PENDING, "Pendente"],
        [PAYMENT_STATUSES.PROCESSING, "Em processamento"],
        [PAYMENT_STATUSES.PAID, "Pago"],
        [PAYMENT_STATUSES.FAILED, "Recusado"],
        [PAYMENT_STATUSES.CANCELLED, "Cancelado"],
        [PAYMENT_STATUSES.REFUNDED, "Reembolsado"],
        [PAYMENT_STATUSES.PARTIALLY_REFUNDED, "Reembolsado em parte"],
    ])("renders a %s payment as %s", (status, label) => {
        render(
            <AdminPaymentList
                items={[buildPayment({ status })]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(screen.getByText(label)).toBeInTheDocument();
    });

    it("links to the reservation and formats the amount in BRL", () => {
        render(
            <AdminPaymentList
                items={[buildPayment({ refundCount: 2 })]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(
            screen.getByRole("link", { name: "Reserva ABCD2345" }),
        ).toHaveAttribute("href", "/admin/reservations/reservation-1");
        expect(screen.getByText("R$ 1.320,00")).toBeInTheDocument();
        expect(screen.getByText(/PIX · à vista/)).toHaveTextContent(
            "2 reembolsos",
        );
    });

    it("shows the empty state", () => {
        render(
            <AdminPaymentList items={[]} page={1} pageSize={20} total={0} />,
        );

        expect(
            screen.getByText("Nenhum pagamento encontrado"),
        ).toBeInTheDocument();
    });
});

describe("AdminRefundList", () => {
    it.each([
        [REFUND_STATUSES.REQUESTED, "Solicitado"],
        [REFUND_STATUSES.PROCESSING, "Em processamento"],
        [REFUND_STATUSES.COMPLETED, "Concluído"],
        [REFUND_STATUSES.FAILED, "Falhou"],
    ])("renders a %s refund as %s", (status, label) => {
        render(
            <AdminRefundList
                items={[buildRefund({ status })]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(screen.getByText(label)).toBeInTheDocument();
    });

    it("explains only a failed refund", () => {
        const { rerender } = render(
            <AdminRefundList
                items={[buildRefund({ status: REFUND_STATUSES.FAILED })]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(screen.getByText(REFUND_FAILURE_HINT)).toBeInTheDocument();

        rerender(
            <AdminRefundList
                items={[buildRefund()]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(screen.queryByText(REFUND_FAILURE_HINT)).not.toBeInTheDocument();
    });

    it("shows the room, hotel, reservation link and BRL amount", () => {
        render(
            <AdminRefundList
                items={[buildRefund()]}
                page={1}
                pageSize={20}
                total={1}
            />,
        );

        expect(
            screen.getByText(
                "Pousada Serra Azul · Unidade Centro · Quarto 101",
            ),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Reserva ABCD2345" }),
        ).toHaveAttribute("href", "/admin/reservations/reservation-1");
        expect(screen.getByText("R$ 660,50")).toBeInTheDocument();
    });

    it("keeps the status in the pagination links", () => {
        render(
            <AdminRefundList
                items={[buildRefund({ status: REFUND_STATUSES.FAILED })]}
                status={REFUND_STATUSES.FAILED}
                page={1}
                pageSize={20}
                total={41}
            />,
        );

        expect(screen.getByRole("link", { name: /próxima/i })).toHaveAttribute(
            "href",
            "/admin/refunds?status=FAILED&page=2",
        );
    });

    it("shows the empty state", () => {
        render(<AdminRefundList items={[]} page={1} pageSize={20} total={0} />);

        expect(
            screen.getByText("Nenhum reembolso encontrado"),
        ).toBeInTheDocument();
    });
});
