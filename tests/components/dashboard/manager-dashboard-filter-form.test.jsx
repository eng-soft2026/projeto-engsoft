import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ManagerDashboardFilterForm } from "../../../src/modules/dashboard/components/manager-dashboard-filter-form.jsx";

const HOTEL_ID = "hotel-1";

describe("ManagerDashboardFilterForm", () => {
    it("starts with empty dates and the hotel dependent fields disabled", () => {
        render(<ManagerDashboardFilterForm />);

        expect(screen.getByLabelText("De (check-in)")).toHaveValue("");
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue("");
        expect(screen.getByLabelText("Unidade")).toBeDisabled();
        expect(screen.getByLabelText("Tipo de acomodação")).toBeDisabled();
    });

    it("keeps the selected dates and marks inactive room types", () => {
        render(
            <ManagerDashboardFilterForm
                filters={{
                    hotelId: HOTEL_ID,
                    from: "2026-12-10",
                    to: "2026-12-20",
                }}
                period={{ from: "2026-12-01", to: "2027-01-01" }}
                hotels={[{ id: HOTEL_ID, name: "Pousada Serra Azul" }]}
                roomTypes={[
                    { id: "type-1", name: "Standard", isActive: true },
                    { id: "type-2", name: "Luxo", isActive: false },
                ]}
            />,
        );

        expect(screen.getByLabelText("De (check-in)")).toHaveValue(
            "2026-12-10",
        );
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue(
            "2026-12-20",
        );
        expect(screen.getByLabelText("Tipo de acomodação")).toBeEnabled();
        expect(
            screen.getByRole("option", { name: "Luxo (inativo)" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("option", { name: "Standard" }),
        ).toBeInTheDocument();
    });
});
