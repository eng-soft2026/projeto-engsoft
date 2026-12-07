import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    AdminDashboardView,
    formatDashboardPeriod,
} from "../../../src/modules/dashboard/components/admin-dashboard-view.jsx";

const ALERT = Object.freeze({
    hotelId: "hotel-1",
    hotelName: "Pousada Serra Azul",
    unitId: "unit-1",
    unitName: "Unidade Centro",
    date: "2026-12-10",
    occupied: 11,
    physicalCapacity: 10,
});

function buildDashboard(alerts = []) {
    return {
        users: {
            period: { from: "2026-11-06", to: "2026-12-06" },
            newCustomers: 12,
            newManagers: 3,
        },
        hotels: { underReview: 4, published: 20, blocked: 2 },
        reviewReports: { pending: 0 },
        overbooking: {
            period: { from: "2026-12-06", to: "2027-01-05" },
            alerts,
        },
    };
}

function getCardLink(label) {
    const indicators = screen.getByRole("list", {
        name: "Indicadores da plataforma",
    });
    return within(indicators).getByText(label).closest("a");
}

describe("AdminDashboardView", () => {
    it("renders each indicator card with its value and link", () => {
        render(<AdminDashboardView dashboard={buildDashboard()} />);

        const expected = [
            ["Novos clientes", "12", "/admin/users?role=CUSTOMER"],
            ["Novos gestores", "3", "/admin/users?role=MANAGER"],
            ["Hotéis em análise", "4", "/admin/hotels?status=UNDER_REVIEW"],
            ["Denúncias pendentes", "0", "/admin/reports"],
            ["Hotéis bloqueados", "2", "/admin/hotels?status=BLOCKED"],
        ];
        for (const [label, value, href] of expected) {
            const link = getCardLink(label);
            expect(link).toHaveAttribute("href", href);
            expect(within(link).getByText(value)).toBeInTheDocument();
        }
        expect(
            screen.getAllByText("Últimos 30 dias (06/11/2026 a 06/12/2026)"),
        ).toHaveLength(2);
    });

    it("hides the overbooking alert when the list is empty", () => {
        render(<AdminDashboardView dashboard={buildDashboard()} />);

        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(
            screen.queryByText("Ocupação acima da capacidade física"),
        ).not.toBeInTheDocument();
    });

    it("shows the overbooking alert with each night linked to the admin hotel detail", () => {
        render(<AdminDashboardView dashboard={buildDashboard([ALERT])} />);

        const alert = screen.getByRole("alert");
        expect(
            within(alert).getByText("Ocupação acima da capacidade física"),
        ).toBeInTheDocument();
        expect(
            within(alert).getByRole("link", { name: "Pousada Serra Azul" }),
        ).toHaveAttribute("href", "/admin/hotels/hotel-1");
        expect(within(alert).getByText(/Unidade Centro/)).toBeInTheDocument();
        expect(within(alert).getByText("10/12/2026")).toHaveAttribute(
            "dateTime",
            "2026-12-10",
        );
        expect(
            within(alert).getByText("11 ocupados / 10 físicos"),
        ).toBeInTheDocument();
        expect(
            within(alert).getByText(/06\/12\/2026 a 05\/01\/2027/),
        ).toBeInTheDocument();
    });
});

describe("formatDashboardPeriod", () => {
    it("formats both bounds as Brazilian dates", () => {
        expect(
            formatDashboardPeriod({ from: "2026-11-06", to: "2026-12-06" }),
        ).toBe("06/11/2026 a 06/12/2026");
    });
});
