import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    SearchResultCard,
    formatAvailableRooms,
    formatLocation,
    formatNights,
    formatRating,
} from "../../../src/modules/search/components/search-result-card.jsx";
import { buildSearchResult } from "./search-result-fixtures.js";

function renderCard(result) {
    return render(
        <SearchResultCard
            result={result}
            href={result.href}
            onSelect={() => {}}
        />,
    );
}

describe("SearchResultCard", () => {
    it("shows the price per night and the stay total", () => {
        renderCard(buildSearchResult());

        expect(screen.getByText("R$ 450,00")).toBeInTheDocument();
        expect(
            screen.getByText("R$ 1.350,00 no total (3 noites)"),
        ).toBeInTheDocument();
    });

    it("strikes through the price without the promotion", () => {
        const { unmount } = renderCard(
            buildSearchResult({
                price: {
                    total: "1080.00",
                    perNight: "360.00",
                    originalTotal: "1350.00",
                    originalPerNight: "450.00",
                    nights: 3,
                },
            }),
        );

        expect(screen.getByText("R$ 450,00").tagName).toBe("S");
        expect(screen.getByText("R$ 360,00")).toBeInTheDocument();
        unmount();

        renderCard(buildSearchResult());
        expect(screen.getByText("R$ 450,00").tagName).not.toBe("S");
    });

    it("asks for dates when there is no price", () => {
        renderCard(buildSearchResult({ price: null }));

        expect(
            screen.getByText("Informe as datas para ver o preço."),
        ).toBeInTheDocument();
    });

    it("shows the rating or its absence", () => {
        const { unmount } = renderCard(buildSearchResult());
        expect(screen.getByText("Sem avaliações")).toBeInTheDocument();
        unmount();

        renderCard(
            buildSearchResult({ rating: { average: "4.5", count: 12 } }),
        );
        expect(screen.getByText("4,5 (12 avaliações)")).toBeInTheDocument();
    });

    it("links the unit and shows the cover or its placeholder", () => {
        const { unmount } = renderCard(buildSearchResult());
        expect(screen.getByRole("link")).toHaveAttribute(
            "href",
            buildSearchResult().href,
        );
        expect(
            screen.getByRole("img", { name: "Sem foto" }),
        ).toBeInTheDocument();
        unmount();

        renderCard(
            buildSearchResult({
                coverImage: {
                    url: "https://res.cloudinary.com/demo/capa.jpg",
                    width: 800,
                    height: 600,
                },
            }),
        );
        expect(
            screen.getByRole("img", {
                name: "Foto de capa de Hotel Atlântico",
            }),
        ).toBeInTheDocument();
    });
});

describe("formatLocation", () => {
    it("joins neighborhood, city and state", () => {
        expect(
            formatLocation({
                neighborhood: "Gonzaga",
                city: "Santos",
                state: "SP",
            }),
        ).toBe("Gonzaga, Santos - SP");
    });

    it("skips a missing neighborhood", () => {
        expect(
            formatLocation({ neighborhood: null, city: "Santos", state: "SP" }),
        ).toBe("Santos - SP");
    });

    it("skips a missing state", () => {
        expect(
            formatLocation({
                neighborhood: "Gonzaga",
                city: "Santos",
                state: null,
            }),
        ).toBe("Gonzaga, Santos");
    });
});

describe("singular labels", () => {
    it("formats one night and one room", () => {
        expect(formatNights(1)).toBe("1 noite");
        expect(formatAvailableRooms(1)).toBe("1 quarto disponível");
    });
});

describe("formatRating", () => {
    it("uses the singular for one review", () => {
        expect(formatRating({ average: "5", count: 1 })).toBe(
            "5 (1 avaliação)",
        );
    });
});
