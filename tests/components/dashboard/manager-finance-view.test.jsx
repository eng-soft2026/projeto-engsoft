import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    buildManagerFinanceRows,
    ManagerFinanceView,
} from "../../../src/modules/dashboard/components/manager-finance-view.jsx";

function dashboard(overrides = {}) {
    return {
        period: { from: "2026-12-01", to: "2027-01-01" },
        revenue: {
            grossAmount: "12345.60",
            platformCommission: "1234.56",
            netAmount: "11111.04",
        },
        ...overrides,
    };
}

describe("ManagerFinanceView", () => {
    it("formats the amounts returned by analytics as BRL", () => {
        render(<ManagerFinanceView dashboard={dashboard()} />);

        const section = screen
            .getByRole("heading", { name: "Resumo financeiro" })
            .closest("section");
        const expectRow = (label, value) => {
            const term = within(section).getByText(label, { selector: "dt" });
            const row = term.parentElement.parentElement;
            expect(
                within(row).getByText(value, { selector: "dd" }),
            ).toBeInTheDocument();
        };

        expectRow("Receita bruta", "R$ 12.345,60");
        expectRow("Comissão da plataforma", "R$ 1.234,56");
        expectRow("Valor líquido", "R$ 11.111,04");
    });

    it("uses the API values without recalculating the total", () => {
        const input = dashboard();
        expect(
            buildManagerFinanceRows(input).map(({ amount }) => amount),
        ).toEqual(["12345.60", "1234.56", "11111.04"]);
    });

    it("shows an empty state when the period has no revenue", () => {
        render(
            <ManagerFinanceView
                dashboard={dashboard({
                    revenue: {
                        grossAmount: "0.00",
                        platformCommission: "0.00",
                        netAmount: "0.00",
                    },
                })}
            />,
        );

        expect(
            screen.getByText("Nenhuma receita no período"),
        ).toBeInTheDocument();
    });
});
