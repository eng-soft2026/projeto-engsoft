import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeSection } from "../../../src/modules/home/components/home-section.jsx";
import {
    PopularDestinations,
    formatCheckIns,
} from "../../../src/modules/home/components/popular-destinations.jsx";
import {
    RecentSearches,
    formatGuests,
} from "../../../src/modules/home/components/recent-searches.jsx";

const RECENT_SEARCH = {
    id: "search-1",
    destination: "Gramado, RS",
    checkIn: "2026-12-12",
    checkOut: "2026-12-15",
    guests: 2,
    filters: { city: "Gramado", state: "RS", adults: 2, rooms: 1 },
    createdAt: "2026-12-01T10:00:00.000Z",
};

describe("HomeSection", () => {
    it("labels the section with its heading and description", () => {
        render(
            <HomeSection id="offers" title="Ofertas" description="Promoções.">
                <p>Conteúdo</p>
            </HomeSection>,
        );

        expect(screen.getByRole("region", { name: "Ofertas" })).toBeVisible();
        expect(screen.getByText("Promoções.")).toBeInTheDocument();
        expect(screen.getByText("Conteúdo")).toBeInTheDocument();
    });

    it("omits the description when not given", () => {
        const { container } = render(
            <HomeSection id="offers" title="Ofertas" />,
        );

        expect(container.querySelectorAll("p")).toHaveLength(0);
    });
});

describe("PopularDestinations", () => {
    it("links each destination to the search by city and state", () => {
        render(
            <PopularDestinations
                destinations={[
                    { city: "Gramado", state: "RS", checkIns: 12 },
                    { city: "Paraty", state: "RJ", checkIns: 1 },
                ]}
            />,
        );

        expect(
            screen.getByRole("link", { name: /Gramado, RS/ }),
        ).toHaveAttribute("href", "/search?city=Gramado&state=RS");
        expect(screen.getByText("12 hospedagens")).toBeInTheDocument();
        expect(screen.getByText("1 hospedagem")).toBeInTheDocument();
    });

    it("shows an empty state without destinations", () => {
        render(<PopularDestinations destinations={[]} />);

        expect(
            screen.getByText("Ainda não há destinos populares"),
        ).toBeInTheDocument();
    });

    it("formats the check-in count", () => {
        expect(formatCheckIns(0)).toBe("0 hospedagens");
    });
});

describe("RecentSearches", () => {
    it("links each search to its saved parameters", () => {
        render(<RecentSearches searches={[RECENT_SEARCH]} />);

        const link = screen.getByRole("link", { name: /Gramado, RS/ });
        expect(link).toHaveAttribute(
            "href",
            "/search?city=Gramado&state=RS&adults=2&rooms=1&checkIn=2026-12-12&checkOut=2026-12-15",
        );
        expect(link).toHaveTextContent("12/12/2026 a 15/12/2026 · 2 hóspedes");
    });

    it("names a search without destination", () => {
        render(
            <RecentSearches
                searches={[{ ...RECENT_SEARCH, destination: "", guests: 1 }]}
            />,
        );

        expect(
            screen.getByRole("link", { name: /Qualquer destino/ }),
        ).toHaveTextContent("1 hóspede");
    });

    it("shows an empty state without searches", () => {
        render(<RecentSearches searches={[]} />);

        expect(
            screen.getByText("Nenhuma pesquisa recente"),
        ).toBeInTheDocument();
    });

    it("formats the guest count", () => {
        expect(formatGuests(3)).toBe("3 hóspedes");
    });
});
