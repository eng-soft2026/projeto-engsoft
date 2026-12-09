import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import { AdminReservationFilterForm } from "../../../src/modules/reservations/components/admin-reservation-filter-form.jsx";

describe("AdminReservationFilterForm", () => {
    it("starts empty and submits to the admin reservations page", () => {
        render(<AdminReservationFilterForm />);

        const form = screen.getByRole("form", { name: "Filtrar reservas" });
        expect(form).toHaveAttribute("action", "/admin/reservations");
        expect(screen.getByLabelText("Status")).toHaveValue("");
        expect(screen.getByLabelText("Código")).toHaveValue("");
        expect(screen.getByRole("link", { name: "Limpar" })).toHaveAttribute(
            "href",
            "/admin/reservations",
        );
    });

    it("keeps the selected filters", () => {
        render(
            <AdminReservationFilterForm
                filters={{
                    status: RESERVATION_STATUSES.CANCELLED,
                    code: "ABCD2345",
                }}
            />,
        );

        expect(screen.getByLabelText("Status")).toHaveValue(
            RESERVATION_STATUSES.CANCELLED,
        );
        expect(screen.getByLabelText("Código")).toHaveValue("ABCD2345");
    });
});
