import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    HomeOffers,
    formatDiscount,
    formatOfferConditions,
} from "../../../src/modules/home/components/home-offers.jsx";

const OFFER = Object.freeze({
    id: "promo-1",
    name: "Verão no litoral",
    discountType: "PERCENTAGE",
    discountValue: "15.00",
    minimumNights: 2,
    stayFrom: "2026-12-10",
    stayUntil: "2027-02-28",
    validUntil: "2027-01-31",
    hotel: {
        id: "hotel-1",
        name: "Hotel Atlântico",
        category: "4 estrelas",
        coverImage: null,
    },
});

describe("formatDiscount", () => {
    it("formats a percentage and a fixed amount per night", () => {
        expect(formatDiscount(OFFER)).toBe("15% de desconto");
        expect(
            formatDiscount({
                discountType: "PERCENTAGE",
                discountValue: "12.50",
            }),
        ).toBe("12,5% de desconto");
        expect(
            formatDiscount({
                discountType: "FIXED_AMOUNT",
                discountValue: "30.00",
            }),
        ).toBe("R$ 30,00 de desconto por diária");
    });
});

describe("formatOfferConditions", () => {
    it("shows the stay window and the minimum nights above one", () => {
        expect(formatOfferConditions(OFFER)).toBe(
            "Estadias de 10/12/2026 a 28/02/2027, mínimo de 2 noites",
        );
        expect(formatOfferConditions({ ...OFFER, minimumNights: 1 })).toBe(
            "Estadias de 10/12/2026 a 28/02/2027",
        );
    });
});

describe("HomeOffers", () => {
    it("links each offer to its hotel page", () => {
        render(<HomeOffers offers={[OFFER]} />);

        expect(screen.getByRole("link")).toHaveAttribute(
            "href",
            "/hotels/hotel-1",
        );
        expect(screen.getByText("15% de desconto")).toBeInTheDocument();
        expect(screen.getByText("Hotel Atlântico")).toBeInTheDocument();
        expect(screen.getByText("Válida até 31/01/2027")).toBeInTheDocument();
    });

    it("shows the empty state without offers", () => {
        render(<HomeOffers offers={[]} />);

        expect(
            screen.getByText("Nenhuma oferta no momento"),
        ).toBeInTheDocument();
    });
});
