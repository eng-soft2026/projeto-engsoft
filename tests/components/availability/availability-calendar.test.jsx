import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ROOM_STATUSES } from "../../../src/constants/room-statuses.js";
import {
    buildCalendarDays,
    getCalendarGridRange,
} from "../../../src/modules/availability/calendar-days.js";
import {
    AvailabilityCalendar,
    CalendarRoomSelector,
    CalendarUnitSelector,
} from "../../../src/modules/availability/components/availability-calendar.jsx";

const MONTH = "2026-12";
const HOTEL_ID = "hotel-1";
const UNIT_ID = "unit-1";

const ROOMS = Object.freeze([
    {
        id: "room-1",
        number: "101",
        status: ROOM_STATUSES.AVAILABLE,
        isRoomTypeActive: true,
    },
    {
        id: "room-2",
        number: "102",
        status: ROOM_STATUSES.AVAILABLE,
        isRoomTypeActive: true,
    },
]);

const DAYS = buildCalendarDays(getCalendarGridRange(MONTH), {
    today: "2026-12-06",
    rooms: ROOMS,
    unitBlocks: [],
    roomBlocks: [
        {
            id: "block-1",
            roomId: "room-2",
            startDate: "2026-12-10",
            endDate: "2026-12-11",
            reason: "Pintura",
        },
    ],
    reservations: [
        {
            id: "item-1",
            roomId: "room-1",
            reservationCode: "RSV-1",
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        },
    ],
});

function findCell(date) {
    return screen
        .getAllByRole("cell")
        .find((cell) => cell.querySelector(`time[datetime="${date}"]`));
}

describe("AvailabilityCalendar", () => {
    it("shows the month with navigation links that keep the filters", () => {
        render(
            <AvailabilityCalendar
                hotelId={HOTEL_ID}
                unitId={UNIT_ID}
                roomId="room-1"
                month={MONTH}
                days={DAYS}
            />,
        );

        expect(
            screen.getByRole("heading", { name: "dezembro de 2026" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Mês anterior" }),
        ).toHaveAttribute(
            "href",
            "/manager/hotels/hotel-1/availability?unit=unit-1&room=room-1&month=2026-11",
        );
        expect(
            screen.getByRole("link", { name: "Próximo mês" }),
        ).toHaveAttribute(
            "href",
            "/manager/hotels/hotel-1/availability?unit=unit-1&room=room-1&month=2027-01",
        );
        expect(screen.getAllByRole("row")).toHaveLength(6);
    });

    it("shows the state of the selected room with the check-out day free", () => {
        render(
            <AvailabilityCalendar
                hotelId={HOTEL_ID}
                unitId={UNIT_ID}
                roomId="room-1"
                month={MONTH}
                days={DAYS}
            />,
        );

        expect(
            within(findCell("2026-12-10")).getByText("Reservado"),
        ).toHaveAttribute("title", "Reserva RSV-1");
        expect(
            within(findCell("2026-12-12")).getByText("Livre"),
        ).toBeInTheDocument();
        expect(
            within(findCell("2026-12-06")).getByText("(hoje)"),
        ).toBeInTheDocument();
    });

    it("shows the block reason of a blocked room and free nights", () => {
        render(
            <AvailabilityCalendar
                hotelId={HOTEL_ID}
                unitId={UNIT_ID}
                roomId="room-2"
                month={MONTH}
                days={DAYS}
            />,
        );

        expect(
            within(findCell("2026-12-10")).getByText("Bloqueado"),
        ).toHaveAttribute("title", "Pintura");
        expect(
            within(findCell("2026-12-11")).getByText("Livre"),
        ).toHaveAttribute("title", "Livre");
    });

    it("shows the room counts per state for the whole unit", () => {
        render(
            <AvailabilityCalendar
                hotelId={HOTEL_ID}
                unitId={UNIT_ID}
                month={MONTH}
                days={DAYS}
            />,
        );

        const cell = findCell("2026-12-10");
        expect(within(cell).getByText("1 reservado")).toBeInTheDocument();
        expect(within(cell).getByText("1 bloqueado")).toBeInTheDocument();
        expect(within(cell).queryByText(/livres?$/)).not.toBeInTheDocument();
        expect(
            within(findCell("2026-12-20")).getByText("2 livres"),
        ).toBeInTheDocument();
    });
});

describe("calendar selectors", () => {
    it("links each unit to the same month and marks the selected one", () => {
        render(
            <CalendarUnitSelector
                hotelId={HOTEL_ID}
                units={[
                    { id: UNIT_ID, name: "Centro", isActive: true },
                    { id: "unit-2", name: "Praia", isActive: false },
                ]}
                selectedUnitId={UNIT_ID}
                month={MONTH}
            />,
        );

        expect(screen.getByRole("link", { name: "Centro" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(
            screen.getByRole("link", { name: "Praia (inativa)" }),
        ).toHaveAttribute(
            "href",
            "/manager/hotels/hotel-1/availability?unit=unit-2&month=2026-12",
        );
    });

    it("offers the whole unit and each room", () => {
        render(
            <CalendarRoomSelector
                hotelId={HOTEL_ID}
                unitId={UNIT_ID}
                rooms={ROOMS}
                month={MONTH}
            />,
        );

        expect(
            screen.getByRole("link", { name: "Todos os quartos" }),
        ).toHaveAttribute("aria-current", "page");
        expect(
            screen.getByRole("link", { name: "Quarto 102" }),
        ).toHaveAttribute(
            "href",
            "/manager/hotels/hotel-1/availability?unit=unit-1&room=room-2&month=2026-12",
        );
    });
});
