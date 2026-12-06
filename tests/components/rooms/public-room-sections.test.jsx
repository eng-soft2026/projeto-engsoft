import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    PublicRoomAmenities,
    PublicRoomDetails,
    PublicRoomHeader,
    PublicRoomNightlyPrice,
    PublicRoomPriceSummary,
    PublicRoomStayForm,
} from "../../../src/modules/rooms/components/public-room-sections.jsx";

const ROOM = Object.freeze({
    id: "room-1",
    number: "101",
    floor: 2,
    isAccessible: true,
    roomType: {
        name: "Standard",
        description: "Vista para a serra.",
        maxGuests: 3,
        areaM2: "22.50",
        beds: [
            { bedType: "DOUBLE", quantity: 1 },
            { bedType: "SINGLE", quantity: 1 },
        ],
    },
    unit: {
        id: "unit-1",
        name: "Unidade Centro",
        checkInTime: "14:00",
        checkOutTime: "12:00",
        address: { city: "Gramado", state: "RS" },
    },
    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
});

function getSummaryValue(label) {
    const term = screen.getByText(label, { selector: "dt" });
    return term.nextElementSibling.textContent;
}

describe("public room sections", () => {
    it("renders the title with links to the hotel and to the unit with the stay", () => {
        render(
            <PublicRoomHeader
                room={ROOM}
                stayParams={{ checkIn: "2027-03-10", checkOut: "2027-03-12" }}
            />,
        );

        expect(
            screen.getByRole("heading", {
                level: 1,
                name: "Quarto 101 · Standard",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Pousada Serra Azul" }),
        ).toHaveAttribute("href", "/hotels/hotel-1");
        expect(
            screen.getByRole("link", { name: "Unidade Centro" }),
        ).toHaveAttribute(
            "href",
            "/units/unit-1?checkIn=2027-03-10&checkOut=2027-03-12",
        );
    });

    it("lists beds, capacity, area, floor, accessibility and times", () => {
        render(<PublicRoomDetails room={ROOM} />);

        const details = screen.getByRole("region", { name: "Sobre o quarto" });
        expect(details).toHaveTextContent("Vista para a serra.");
        expect(details).toHaveTextContent("1× Casal, 1× Solteiro");
        expect(details).toHaveTextContent("Até 3 hóspedes");
        expect(details).toHaveTextContent("22,50 m²");
        expect(details).toHaveTextContent("Andar 2");
        expect(details).toHaveTextContent("Acessível");
        expect(details).toHaveTextContent("Check-in a partir das 14:00");
        expect(details).toHaveTextContent("Check-out até as 12:00");
    });

    it("renders amenities or the empty message", () => {
        const { rerender } = render(
            <PublicRoomAmenities
                amenities={[{ id: "a-1", name: "Frigobar" }]}
            />,
        );
        expect(screen.getByText("Frigobar")).toBeInTheDocument();

        rerender(<PublicRoomAmenities amenities={[]} />);
        expect(
            screen.getByText("Nenhuma comodidade informada."),
        ).toBeInTheDocument();
    });

    it("shows the summary as nights × price, fee and total", () => {
        render(
            <PublicRoomPriceSummary
                summary={{
                    nightCount: 3,
                    nightGroups: [
                        { price: "200.00", nightCount: 2, amount: "400.00" },
                        { price: "300.00", nightCount: 1, amount: "300.00" },
                    ],
                    subtotalAmount: "700.00",
                    discountAmount: null,
                    serviceFee: "70.00",
                    totalPrice: "770.00",
                }}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "Resumo de 3 noites" }),
        ).toBeInTheDocument();
        expect(getSummaryValue("R$ 200,00 × 2 noites")).toBe("R$ 400,00");
        expect(getSummaryValue("R$ 300,00 × 1 noite")).toBe("R$ 300,00");
        expect(getSummaryValue("Subtotal")).toBe("R$ 700,00");
        expect(getSummaryValue("Taxa de serviço")).toBe("R$ 70,00");
        expect(getSummaryValue("Total")).toBe("R$ 770,00");
        expect(screen.queryByText("Desconto")).not.toBeInTheDocument();
    });

    it("omits the subtotal for a single price and shows a discount", () => {
        render(
            <PublicRoomPriceSummary
                summary={{
                    nightCount: 2,
                    nightGroups: [
                        { price: "250.00", nightCount: 2, amount: "500.00" },
                    ],
                    subtotalAmount: "500.00",
                    discountAmount: "50.00",
                    serviceFee: "45.00",
                    totalPrice: "495.00",
                }}
            />,
        );

        expect(getSummaryValue("R$ 250,00 × 2 noites")).toBe("R$ 500,00");
        expect(screen.queryByText("Subtotal")).not.toBeInTheDocument();
        expect(getSummaryValue("Desconto")).toBe("- R$ 50,00");
    });

    it("submits the stay to the room page keeping the guest params", () => {
        render(
            <PublicRoomStayForm
                roomId="room-1"
                stayParams={{
                    checkIn: "2027-03-10",
                    checkOut: "2027-03-12",
                    adults: "2",
                }}
            />,
        );

        const form = screen.getByRole("form", { name: "Datas da estadia" });
        expect(form).toHaveAttribute("action", "/rooms/room-1");
        expect(within(form).getByLabelText(/Check-in/)).toHaveValue(
            "2027-03-10",
        );
        expect(within(form).getByLabelText(/Check-out/)).toHaveValue(
            "2027-03-12",
        );
        expect(form.querySelector('input[name="adults"]')).toHaveValue("2");
        expect(form.querySelector('input[name="rooms"]')).toBeNull();
    });

    it("shows the nightly price", () => {
        const { container } = render(<PublicRoomNightlyPrice price="250.00" />);

        expect(container).toHaveTextContent("R$ 250,00 por noite");
    });
});
