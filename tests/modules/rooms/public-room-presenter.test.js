import { describe, expect, it } from "vitest";
import {
    buildRoomMetadata,
    buildRoomUnitHref,
    collectRoomAmenities,
    formatGuestCapacity,
    formatNightCount,
    groupNightPrices,
    MISSING_STAY_MESSAGE,
    presentPriceSummary,
    resolveBookingState,
    UNAVAILABLE_ROOM_MESSAGE,
} from "../../../src/modules/rooms/public-room-presenter.js";

const ROOM = Object.freeze({
    id: "room-1",
    number: "101",
    amenities: [
        { id: "a-2", name: "Varanda" },
        { id: "a-1", name: "Ar-condicionado" },
    ],
    roomType: {
        name: "Standard",
        amenities: [
            { id: "a-1", name: "Ar-condicionado" },
            { id: "a-3", name: "Frigobar" },
        ],
    },
    unit: { id: "unit-1", name: "Unidade Centro" },
    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
});

function buildNight(stayDate, appliedPrice) {
    return { stayDate, appliedPrice, priceSource: "ROOM" };
}

function buildQuote(nights, overrides = {}) {
    return {
        checkIn: "2027-03-10",
        checkOut: "2027-03-13",
        nightCount: nights.length,
        rooms: [
            {
                roomId: "room-1",
                nights,
                subtotalAmount: "700.00",
                discountAmount: "0.00",
                serviceFee: "70.00",
                totalPrice: "770.00",
                ...overrides,
            },
        ],
    };
}

describe("public room presenter", () => {
    it("formats capacity and night counts", () => {
        expect(formatGuestCapacity(1)).toBe("Até 1 hóspede");
        expect(formatGuestCapacity(3)).toBe("Até 3 hóspedes");
        expect(formatNightCount(1)).toBe("1 noite");
        expect(formatNightCount(2)).toBe("2 noites");
    });

    it("merges type and room amenities without duplicates, by name", () => {
        expect(collectRoomAmenities(ROOM).map(({ name }) => name)).toEqual([
            "Ar-condicionado",
            "Frigobar",
            "Varanda",
        ]);
    });

    it("links back to the unit keeping the stay", () => {
        expect(
            buildRoomUnitHref(ROOM, {
                checkIn: "2027-03-10",
                checkOut: "2027-03-12",
            }),
        ).toBe("/units/unit-1?checkIn=2027-03-10&checkOut=2027-03-12");
    });

    it("groups nights by price with the sum of each group", () => {
        const nights = [
            buildNight("2027-03-10", "200.00"),
            buildNight("2027-03-11", "300.00"),
            buildNight("2027-03-12", "200.00"),
        ];

        expect(groupNightPrices(nights)).toEqual([
            { price: "200.00", nightCount: 2, amount: "400.00" },
            { price: "300.00", nightCount: 1, amount: "300.00" },
        ]);
    });

    it("presents the server quote as nights × price plus fee and total", () => {
        const quote = buildQuote([
            buildNight("2027-03-10", "350.00"),
            buildNight("2027-03-11", "350.00"),
        ]);

        expect(presentPriceSummary(quote)).toEqual({
            nightCount: 2,
            nightGroups: [{ price: "350.00", nightCount: 2, amount: "700.00" }],
            subtotalAmount: "700.00",
            discountAmount: null,
            serviceFee: "70.00",
            totalPrice: "770.00",
        });
    });

    it("keeps a non-zero discount", () => {
        const quote = buildQuote([buildNight("2027-03-10", "700.00")], {
            discountAmount: "50.00",
        });

        expect(presentPriceSummary(quote).discountAmount).toBe("50.00");
    });

    it("resolves when the room can be booked", () => {
        expect(
            resolveBookingState({
                hasDates: false,
                isAvailable: false,
                stayError: null,
            }),
        ).toEqual({ isBookable: false, reason: MISSING_STAY_MESSAGE });
        expect(
            resolveBookingState({
                hasDates: true,
                isAvailable: false,
                stayError: null,
            }),
        ).toEqual({ isBookable: false, reason: UNAVAILABLE_ROOM_MESSAGE });
        expect(
            resolveBookingState({
                hasDates: false,
                isAvailable: false,
                stayError: "Datas inválidas.",
            }),
        ).toEqual({ isBookable: false, reason: "Datas inválidas." });
        expect(
            resolveBookingState({
                hasDates: true,
                isAvailable: true,
                stayError: null,
            }),
        ).toEqual({ isBookable: true, reason: null });
    });

    it("builds the page metadata", () => {
        expect(buildRoomMetadata(ROOM).title).toBe(
            "Quarto 101 · Standard - Pousada Serra Azul | Reserva de Hotéis",
        );
        expect(buildRoomMetadata(null).title).toBe(
            "Quarto não encontrado | Reserva de Hotéis",
        );
    });
});
