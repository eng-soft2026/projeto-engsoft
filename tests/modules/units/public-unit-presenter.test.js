import { describe, expect, it } from "vitest";
import {
    buildHotelHref,
    buildRoomHref,
    buildUnitMetadata,
    filterAvailableRooms,
    formatCheckInTime,
    formatCheckOutTime,
    formatStreetAddress,
    formatZipCode,
    pickUnitStayParams,
    presentPhones,
    toMapCoordinates,
} from "../../../src/modules/units/public-unit-presenter.js";

const ROOMS = Object.freeze([
    { id: "room-1" },
    { id: "room-2" },
    { id: "room-3" },
]);

describe("time formatting", () => {
    it("formats check-in and check-out times", () => {
        expect(formatCheckInTime("14:00")).toBe("Check-in a partir das 14:00");
        expect(formatCheckOutTime("11:30")).toBe("Check-out até as 11:30");
    });
});

describe("presentPhones", () => {
    it("formats mobile and landline phones with call links", () => {
        expect(
            presentPhones([
                { id: "ph-1", phone: "11987654321" },
                { id: "ph-2", phone: "1133334444" },
            ]),
        ).toEqual([
            {
                id: "ph-1",
                label: "(11) 98765-4321",
                href: "tel:+5511987654321",
            },
            {
                id: "ph-2",
                label: "(11) 3333-4444",
                href: "tel:+551133334444",
            },
        ]);
    });
});

describe("address formatting", () => {
    it("joins street, number and optional complement", () => {
        expect(
            formatStreetAddress({
                street: "Rua A",
                number: "10",
                complement: null,
            }),
        ).toBe("Rua A, 10");
        expect(
            formatStreetAddress({
                street: "Rua A",
                number: "10",
                complement: "Sala 2",
            }),
        ).toBe("Rua A, 10 - Sala 2");
    });

    it("masks a full zip code and keeps anything else", () => {
        expect(formatZipCode("01310100")).toBe("01310-100");
        expect(formatZipCode("123")).toBe("123");
    });
});

describe("toMapCoordinates", () => {
    it("converts decimal strings into numbers", () => {
        expect(
            toMapCoordinates({
                latitude: "-23.5505200",
                longitude: "-46.6333080",
            }),
        ).toEqual({ latitude: -23.55052, longitude: -46.633308 });
    });

    it("returns null without an address or coordinates", () => {
        expect(toMapCoordinates(null)).toBeNull();
        expect(
            toMapCoordinates({ latitude: null, longitude: null }),
        ).toBeNull();
    });
});

describe("filterAvailableRooms", () => {
    it("keeps every room when there is no availability filter", () => {
        expect(filterAvailableRooms(ROOMS, null)).toBe(ROOMS);
    });

    it("hides rooms that are not available, keeping the order", () => {
        expect(
            filterAvailableRooms(ROOMS, ["room-3", "room-1"]).map(
                ({ id }) => id,
            ),
        ).toEqual(["room-1", "room-3"]);
    });

    it("hides every room when none is available", () => {
        expect(filterAvailableRooms(ROOMS, [])).toEqual([]);
    });
});

describe("links", () => {
    it("builds the room link keeping only the stay params", () => {
        expect(
            buildRoomHref("room-1", {
                checkIn: "2027-03-10",
                checkOut: "2027-03-12",
                adults: "2",
                children: "0",
                rooms: "1",
                q: "Gramado",
            }),
        ).toBe(
            "/rooms/room-1?checkIn=2027-03-10&checkOut=2027-03-12&adults=2&children=0&rooms=1",
        );
    });

    it("builds the room link without a stay", () => {
        expect(buildRoomHref("room-1", {})).toBe("/rooms/room-1");
    });

    it("builds the hotel link", () => {
        expect(buildHotelHref("hotel-1")).toBe("/hotels/hotel-1");
    });
});

describe("pickUnitStayParams", () => {
    it("reads the first value of repeated params and drops the others", () => {
        expect(
            pickUnitStayParams({
                checkIn: ["2027-03-10", "2027-04-01"],
                checkOut: "2027-03-12",
                sort: "price",
            }),
        ).toEqual({ checkIn: "2027-03-10", checkOut: "2027-03-12" });
    });

    it("accepts missing search params", () => {
        expect(pickUnitStayParams(undefined)).toEqual({});
    });
});

describe("buildUnitMetadata", () => {
    it("uses a generic title for a missing unit", () => {
        expect(buildUnitMetadata(null)).toEqual({
            title: "Unidade não encontrada | Reserva de Hotéis",
        });
    });

    it("omits the place when the unit has no address", () => {
        expect(
            buildUnitMetadata({
                name: "Unidade Centro",
                address: null,
                hotel: { name: "Hotel Sol" },
            }),
        ).toEqual({
            title: "Unidade Centro - Hotel Sol | Reserva de Hotéis",
            description: "Quartos da unidade Unidade Centro do Hotel Sol.",
        });
    });
});
