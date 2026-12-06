import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HOTEL_POLICY_TYPES } from "../../../src/constants/hotel-policy-types.js";
import {
    PublicHotelAcceptances,
    PublicHotelAmenities,
    PublicHotelDescription,
    PublicHotelHeader,
    PublicHotelPolicies,
    PublicHotelUnits,
} from "../../../src/modules/hotels/components/public-hotel-sections.jsx";

const ADDRESS = Object.freeze({
    neighborhood: "Centro",
    city: "Gramado",
    state: "RS",
    latitude: null,
    longitude: null,
});

describe("PublicHotelHeader", () => {
    it("shows the name, category and rating summary", () => {
        render(
            <PublicHotelHeader
                hotel={{
                    name: "Pousada Serra Azul",
                    category: "Pousada",
                    rating: { average: 4.5, count: 2 },
                }}
            />,
        );

        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "Pousada Serra Azul",
            }),
        ).toBeInTheDocument();
        expect(screen.getByText("Pousada")).toBeInTheDocument();
        expect(screen.getByText("4,5 (2 avaliações)")).toBeInTheDocument();
    });
});

describe("PublicHotelDescription", () => {
    it("shows the description under a labelled section", () => {
        render(<PublicHotelDescription description="Vista para a serra." />);

        expect(
            within(
                screen.getByRole("region", { name: "Sobre o hotel" }),
            ).getByText("Vista para a serra."),
        ).toBeInTheDocument();
    });
});

describe("PublicHotelAmenities", () => {
    it("lists the amenities", () => {
        render(
            <PublicHotelAmenities
                amenities={[
                    { id: "am-1", name: "Piscina" },
                    { id: "am-2", name: "Wi-Fi" },
                ]}
            />,
        );

        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        expect(screen.getByText("Wi-Fi")).toBeInTheDocument();
    });

    it("shows a message without amenities", () => {
        render(<PublicHotelAmenities amenities={[]} />);

        expect(
            screen.getByText("Nenhuma comodidade informada."),
        ).toBeInTheDocument();
    });
});

describe("PublicHotelAcceptances", () => {
    it("formats allowed and refused rules with details", () => {
        render(
            <PublicHotelAcceptances
                acceptances={[
                    {
                        id: "ac-1",
                        type: "PETS",
                        typeName: "Animais de estimação",
                        customLabel: null,
                        isAllowed: true,
                        details: "Até 10 kg.",
                    },
                    {
                        id: "ac-2",
                        type: "OTHER",
                        typeName: "Outras regras",
                        customLabel: "Instrumentos musicais",
                        isAllowed: false,
                        details: null,
                    },
                ]}
            />,
        );

        const section = screen.getByRole("region", { name: "Regras da casa" });
        expect(
            within(section).getByText("Animais de estimação: Permitido"),
        ).toBeInTheDocument();
        expect(within(section).getByText("Até 10 kg.")).toBeInTheDocument();
        expect(
            within(section).getByText("Instrumentos musicais: Não permitido"),
        ).toBeInTheDocument();
    });

    it("shows a message without rules", () => {
        render(<PublicHotelAcceptances acceptances={[]} />);

        expect(
            screen.getByText("Nenhuma regra informada."),
        ).toBeInTheDocument();
    });
});

describe("PublicHotelPolicies", () => {
    it("shows each policy with its type label", () => {
        render(
            <PublicHotelPolicies
                policies={[
                    {
                        id: "po-1",
                        type: HOTEL_POLICY_TYPES.PARKING,
                        title: "Vagas",
                        description: "Duas vagas cobertas.",
                    },
                ]}
            />,
        );

        const section = screen.getByRole("region", { name: "Políticas" });
        expect(within(section).getByText("Estacionamento")).toBeInTheDocument();
        expect(within(section).getByText("Vagas")).toBeInTheDocument();
        expect(
            within(section).getByText("Duas vagas cobertas."),
        ).toBeInTheDocument();
    });

    it("shows a message without policies", () => {
        render(<PublicHotelPolicies policies={[]} />);

        expect(
            screen.getByText("Nenhuma política informada."),
        ).toBeInTheDocument();
    });
});

describe("PublicHotelUnits", () => {
    it("links each unit to its page with cover and location", () => {
        render(
            <PublicHotelUnits
                units={[
                    {
                        id: "unit-1",
                        name: "Unidade Centro",
                        address: ADDRESS,
                        coverImage: {
                            id: "img-1",
                            url: "https://img.test/unit.jpg",
                            width: 800,
                            height: 600,
                        },
                    },
                    {
                        id: "unit-2",
                        name: "Unidade Lago",
                        address: null,
                        coverImage: null,
                    },
                ]}
            />,
        );

        const section = screen.getByRole("region", { name: "Unidades" });
        expect(
            within(section).getByRole("link", { name: "Unidade Centro" }),
        ).toHaveAttribute("href", "/units/unit-1");
        expect(
            within(section).getByText("Centro, Gramado - RS"),
        ).toBeInTheDocument();
        expect(
            within(section).getByRole("img", {
                name: "Foto de capa de Unidade Centro",
            }),
        ).toHaveAttribute("src", "https://img.test/unit.jpg");
        expect(
            within(section).getByRole("img", { name: "Sem foto" }),
        ).toBeInTheDocument();
    });

    it("shows a message without units", () => {
        render(<PublicHotelUnits units={[]} />);

        expect(
            screen.getByText("Nenhuma unidade disponível."),
        ).toBeInTheDocument();
    });
});
