import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    CustomerReservationList,
    ReservationTabsNav,
} from "../../../src/modules/reservations/components/customer-reservation-list.jsx";

const NOW = new Date("2026-12-06T15:00:00.000Z");

function buildSummary(overrides) {
    return {
        id: "reservation-1",
        code: "ABCD2345",
        status: RESERVATION_STATUSES.CONFIRMED,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        holdExpiresAt: null,
        totalAmount: "1440.00",
        roomCount: 2,
        unit: { id: "unit-1", name: "Unidade Centro" },
        hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
        createdAt: "2026-12-01T12:00:00.000Z",
        ...overrides,
    };
}

describe("ReservationTabsNav", () => {
    it("links every tab and marks the current one", () => {
        render(<ReservationTabsNav tab="past" />);

        expect(screen.getByRole("link", { name: "Próximas" })).toHaveAttribute(
            "href",
            "/reservations?tab=upcoming",
        );
        expect(screen.getByRole("link", { name: "Passadas" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(
            screen.getByRole("link", { name: "Canceladas" }),
        ).not.toHaveAttribute("aria-current");
    });
});

describe("CustomerReservationList", () => {
    it("shows the empty state of the tab", () => {
        render(
            <CustomerReservationList
                items={[]}
                tab="cancelled"
                page={1}
                pageSize={20}
                total={0}
                now={NOW}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "Nenhuma reserva cancelada" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
    });

    it("lists each reservation with its stay, total in BRL and status", () => {
        render(
            <CustomerReservationList
                items={[
                    buildSummary({}),
                    buildSummary({
                        id: "reservation-2",
                        code: "WXYZ6789",
                        status: RESERVATION_STATUSES.PENDING_PAYMENT,
                        holdExpiresAt: "2026-12-06T14:00:00.000Z",
                        roomCount: 1,
                        totalAmount: "220.00",
                    }),
                ]}
                tab="upcoming"
                page={1}
                pageSize={20}
                total={2}
                now={NOW}
            />,
        );

        const [first, second] = screen.getAllByRole("listitem");
        expect(
            within(first).getByRole("link", {
                name: "Pousada Serra Azul · Unidade Centro",
            }),
        ).toHaveAttribute("href", "/reservations/reservation-1");
        expect(first).toHaveTextContent(
            "10/12/2026 a 12/12/2026 · 2 quartos · Código ABCD2345",
        );
        expect(within(first).getByText("R$ 1.440,00")).toBeInTheDocument();
        expect(within(first).getByText("Confirmada")).toBeInTheDocument();
        expect(second).toHaveTextContent("1 quarto");
        expect(within(second).getByText("R$ 220,00")).toBeInTheDocument();
        expect(
            within(second).getByText("Pagamento expirado"),
        ).toBeInTheDocument();
    });

    it("names a reservation without a unit as an unavailable hotel", () => {
        render(
            <CustomerReservationList
                items={[buildSummary({ unit: null, hotel: null })]}
                tab="past"
                page={1}
                pageSize={20}
                total={1}
                now={NOW}
            />,
        );

        expect(
            screen.getByRole("link", { name: "Hotel indisponível" }),
        ).toBeInTheDocument();
    });

    it("keeps the tab in the pagination links", () => {
        render(
            <CustomerReservationList
                items={[buildSummary({})]}
                tab="past"
                page={1}
                pageSize={1}
                total={2}
                now={NOW}
            />,
        );

        expect(
            screen
                .getAllByRole("link")
                .some(
                    (link) =>
                        link.getAttribute("href") ===
                        "/reservations?tab=past&page=2",
                ),
        ).toBe(true);
    });
});
