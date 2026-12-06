import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SearchFilterChips } from "../../../src/modules/search/components/search-filter-chips.jsx";

const CHIPS = [
    {
        key: "minRating",
        label: "Nota a partir de 4",
        href: "/search?q=Gramado",
    },
    {
        key: "accessible",
        label: "Acessível",
        href: "/search?q=Gramado&minRating=4",
    },
];

describe("SearchFilterChips", () => {
    it("links each active filter to the search without it", () => {
        render(
            <SearchFilterChips chips={CHIPS} clearHref="/search?q=Gramado" />,
        );

        const list = screen.getByRole("list", { name: "Filtros ativos" });
        expect(within(list).getAllByRole("listitem")).toHaveLength(2);
        expect(
            screen.getByRole("link", { name: "Remover filtro Acessível" }),
        ).toHaveAttribute("href", "/search?q=Gramado&minRating=4");
    });

    it("clears every filter", () => {
        render(
            <SearchFilterChips chips={CHIPS} clearHref="/search?q=Gramado" />,
        );

        expect(
            screen.getByRole("link", { name: "Limpar filtros" }),
        ).toHaveAttribute("href", "/search?q=Gramado");
    });

    it("renders nothing without active filters", () => {
        const { container } = render(
            <SearchFilterChips chips={[]} clearHref="/search" />,
        );

        expect(container).toBeEmptyDOMElement();
    });
});
