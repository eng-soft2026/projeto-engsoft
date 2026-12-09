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

        const rows = screen.getByRole("definition list");
        expect(
            within(rows).getByText("Receita bruta").nextSibling,
        ).toHaveTextContent("R$ 12.345,60");
        expect(
            within(rows).getByText("Comissão da plataforma").nextSibling,
        ).toHaveTextContent("R$ 1.234,56");
        expect(
            within(rows).getByText("Valor líquido").nextSibling,
        ).toHaveTextContent("R$ 11.111,04");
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
