import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
    PublicUnitAmenities,
    PublicUnitContact,
    PublicUnitHeader,
    PublicUnitLocation,
    PublicUnitRooms,
} from "../../../src/modules/units/components/public-unit-sections.jsx";

vi.mock("next/dynamic", () => ({
    default: () =>
        function UnitLocationMapStub({ latitude, longitude, isEditable }) {
            return (
                <div
                    data-testid="unit-location-map"
                    data-position={`${latitude},${longitude}`}
                    data-editable={String(isEditable)}
                />
            );
        },
}));

const ADDRESS = Object.freeze({
    zipCode: "95670000",
    street: "Rua das Hortênsias",
    number: "100",
    complement: "Bloco B",
    neighborhood: "Centro",
    city: "Gramado",
    state: "RS",
    latitude: "-29.3787000",
    longitude: "-50.8740000",
});

const UNIT = Object.freeze({
    id: "unit-1",
    name: "Unidade Centro",
    email: "centro@pousada.test",
    checkInTime: "14:00",
    checkOutTime: "12:00",
    address: ADDRESS,
    phones: [
        { id: "ph-1", phone: "54999998888" },
        { id: "ph-2", phone: "5433334444" },
    ],
    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
});

const STAY = Object.freeze({
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    adults: "2",
});

function buildRoom(overrides = {}) {
    return {
        id: "room-1",
        number: "101",
        floor: 1,
        isAccessible: false,
        effectivePrice: "250.00",
        roomType: { id: "type-1", name: "Standard", maxGuests: 2 },
        ...overrides,
    };
}

describe("PublicUnitHeader", () => {
    it("shows the unit name, the hotel link and the location", () => {
        render(<PublicUnitHeader unit={UNIT} />);

        expect(
            screen.getByRole("heading", { level: 1, name: "Unidade Centro" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Pousada Serra Azul" }),
        ).toHaveAttribute("href", "/hotels/hotel-1");
        expect(screen.getByText("Centro, Gramado - RS")).toBeInTheDocument();
    });
});

describe("PublicUnitContact", () => {
    it("formats the check-in and check-out times", () => {
        render(<PublicUnitContact unit={UNIT} />);

        expect(
            screen.getByText("Check-in a partir das 14:00"),
        ).toBeInTheDocument();
        expect(screen.getByText("Check-out até as 12:00")).toBeInTheDocument();
    });

    it("lists the formatted phones as call links", () => {
        render(<PublicUnitContact unit={UNIT} />);

        expect(
            screen.getByRole("link", { name: "(54) 99999-8888" }),
        ).toHaveAttribute("href", "tel:+5554999998888");
        expect(
            screen.getByRole("link", { name: "(54) 3333-4444" }),
        ).toHaveAttribute("href", "tel:+555433334444");
        expect(
            screen.getByRole("link", { name: "centro@pousada.test" }),
        ).toHaveAttribute("href", "mailto:centro@pousada.test");
    });
});

describe("PublicUnitAmenities", () => {
    it("shows the empty message without amenities", () => {
        render(<PublicUnitAmenities amenities={[]} />);

        expect(
            screen.getByText("Nenhuma comodidade informada."),
        ).toBeInTheDocument();
    });

    it("lists the amenities", () => {
        render(
            <PublicUnitAmenities amenities={[{ id: "a", name: "Wi-Fi" }]} />,
        );

        expect(screen.getByText("Wi-Fi")).toBeInTheDocument();
    });
});

describe("PublicUnitLocation", () => {
    it("shows the full address and a read-only map", () => {
        render(
            <PublicUnitLocation
                unitId="unit-1"
                address={ADDRESS}
                coordinates={{ latitude: -29.3787, longitude: -50.874 }}
            />,
        );

        expect(
            screen.getByText(/Rua das Hortênsias, 100 - Bloco B/),
        ).toBeInTheDocument();
        expect(screen.getByText(/CEP 95670-000/)).toBeInTheDocument();
        const map = screen.getByTestId("unit-location-map");
        expect(map).toHaveAttribute("data-position", "-29.3787,-50.874");
        expect(map).toHaveAttribute("data-editable", "false");
    });

    it("explains when the unit has no coordinates", () => {
        render(
            <PublicUnitLocation
                unitId="unit-1"
                address={ADDRESS}
                coordinates={null}
            />,
        );

        expect(screen.queryByTestId("unit-location-map")).toBeNull();
        expect(
            screen.getByText("Mapa indisponível para esta unidade."),
        ).toBeInTheDocument();
    });
});

describe("PublicUnitRooms", () => {
    it("links each room keeping the search dates", () => {
        render(
            <PublicUnitRooms
                rooms={[buildRoom({ isAccessible: true })]}
                stayParams={STAY}
                hasDates
                stayError={null}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "Quartos disponíveis" }),
        ).toBeInTheDocument();
        const item = screen.getByRole("listitem");
        expect(
            within(item).getByRole("link", { name: "Quarto 101 · Standard" }),
        ).toHaveAttribute(
            "href",
            "/rooms/room-1?checkIn=2027-03-10&checkOut=2027-03-12&adults=2",
        );
        expect(
            within(item).getByText("Até 2 hóspedes · Andar 1"),
        ).toBeInTheDocument();
        expect(within(item).getByText("Acessível")).toBeInTheDocument();
        expect(within(item).getByText(/250,00/)).toBeInTheDocument();
    });

    it("asks for dates when the search has none", () => {
        render(
            <PublicUnitRooms
                rooms={[buildRoom()]}
                stayParams={{}}
                hasDates={false}
                stayError={null}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "Quartos" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                "Informe as datas na busca para ver só os quartos disponíveis.",
            ),
        ).toBeInTheDocument();
        expect(screen.getByRole("link")).toHaveAttribute(
            "href",
            "/rooms/room-1",
        );
    });

    it("shows the stay error", () => {
        render(
            <PublicUnitRooms
                rooms={[buildRoom()]}
                stayParams={STAY}
                hasDates={false}
                stayError="Datas inválidas."
            />,
        );

        expect(screen.getByRole("alert")).toHaveTextContent("Datas inválidas.");
    });

    it("shows the empty state when no room is available", () => {
        render(
            <PublicUnitRooms
                rooms={[]}
                stayParams={STAY}
                hasDates
                stayError={null}
            />,
        );

        expect(
            screen.getByText("Nenhum quarto disponível"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Tente outras datas para esta unidade."),
        ).toBeInTheDocument();
    });
});
