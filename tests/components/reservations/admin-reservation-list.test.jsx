import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { AdminReservationList } from "../../../src/modules/reservations/components/admin-reservation-list.jsx";

const NOW = new Date("2026-12-06T15:00:00.000Z");

function buildReservation(overrides) {
    return {
        id: "reservation-1",
        code: "ABCD2345",
        status: RESERVATION_STATUSES.CONFIRMED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        roomCount: 1,
        totalAmount: "1320.00",
        hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
        unit: { id: "unit-1", name: "Unidade Centro" },
        customer: { id: "customer-1", name: "Bruno Lima" },
        ...overrides,
    };
}

function renderList(props) {
    return render(
        <AdminReservationList
            items={[buildReservation()]}
            filters={{}}
            page={1}
            pageSize={20}
            total={1}
            now={NOW}
            {...props}
        />,
    );
}

describe("AdminReservationList", () => {
    it("shows the empty state when no reservation matches", () => {
        renderList({ items: [], total: 0 });

        expect(
            screen.getByText("Nenhuma reserva encontrada"),
        ).toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("renders one reservation with its hotel, unit, customer and total", () => {
        renderList();

        expect(screen.getByText("1 reserva encontrada")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Reserva ABCD2345" }),
        ).toHaveAttribute("href", "/admin/reservations/reservation-1");
        expect(
            screen.getByText("Pousada Serra Azul · Unidade Centro"),
        ).toBeInTheDocument();
        expect(screen.getByText(/1 quarto · Cliente Bruno Lima/)).toBeVisible();
        expect(screen.getByText("Confirmada")).toBeInTheDocument();
        expect(screen.getByText("R$ 1.320,00")).toBeInTheDocument();
    });

    it("falls back when the hotel and unit are missing", () => {
        renderList({
            items: [
                buildReservation({ hotel: null, unit: null, roomCount: 2 }),
            ],
        });

        expect(screen.getByText("Hotel indisponível")).toBeInTheDocument();
        expect(
            screen.getByText(/2 quartos · Cliente Bruno Lima/),
        ).toBeVisible();
    });

    it("counts several reservations and keeps the filters in the page links", () => {
        renderList({
            items: [
                buildReservation(),
                buildReservation({ id: "reservation-2", code: "WXYZ6789" }),
            ],
            filters: { status: RESERVATION_STATUSES.CONFIRMED },
            total: 45,
        });

        expect(screen.getByText("45 reservas encontradas")).toBeInTheDocument();
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute(
            "href",
            "/admin/reservations?status=CONFIRMED&page=2",
        );
    });
});
