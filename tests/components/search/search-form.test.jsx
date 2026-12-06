import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../../src/constants/time-zone.js";
import { SearchForm } from "../../../src/modules/search/components/search-form.jsx";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../../src/utils/calendar-date.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { push: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

function shiftToday(days) {
    const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    const date = calendarDateToDate(today);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

async function typeValue(user, label, value) {
    const control = screen.getByLabelText(label);
    await user.clear(control);
    await user.type(control, value);
}

function submit(user) {
    return user.click(screen.getByRole("button", { name: "Pesquisar" }));
}

describe("SearchForm", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("goes to the results with the typed search", async () => {
        const checkIn = shiftToday(7);
        const checkOut = shiftToday(10);
        const { user } = renderWithUser(<SearchForm />);

        await typeValue(user, "Destino", "Gramado");
        await typeValue(user, "Check-in", checkIn);
        await typeValue(user, "Check-out", checkOut);
        await typeValue(user, "Crianças", "1");
        await submit(user);

        await waitFor(() =>
            expect(router.push).toHaveBeenCalledWith(
                `/search?q=Gramado&checkIn=${checkIn}&checkOut=${checkOut}&adults=2&children=1&rooms=1`,
            ),
        );
    });

    it("searches without destination or dates", async () => {
        const { user } = renderWithUser(<SearchForm />);

        await submit(user);

        await waitFor(() =>
            expect(router.push).toHaveBeenCalledWith(
                "/search?adults=2&children=0&rooms=1",
            ),
        );
    });

    it("keeps the active filters on a new search", async () => {
        const { user } = renderWithUser(
            <SearchForm filters={{ minRating: 4, accessible: true }} />,
        );

        await typeValue(user, "Destino", "Gramado");
        await submit(user);

        await waitFor(() =>
            expect(router.push).toHaveBeenCalledWith(
                "/search?q=Gramado&adults=2&children=0&rooms=1&minRating=4&accessible=true",
            ),
        );
    });

    it("refuses a check-out on or before the check-in", async () => {
        const { user } = renderWithUser(<SearchForm />);

        await typeValue(user, "Check-in", shiftToday(5));
        await typeValue(user, "Check-out", shiftToday(5));
        await submit(user);

        expect(
            await screen.findByText(
                "A data de check-out deve ser posterior à de check-in.",
            ),
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Check-out")).toHaveAttribute(
            "aria-invalid",
            "true",
        );
        expect(router.push).not.toHaveBeenCalled();
    });

    it("refuses a check-in more than one year ahead", async () => {
        const { user } = renderWithUser(<SearchForm />);

        await typeValue(user, "Check-in", shiftToday(400));
        await typeValue(user, "Check-out", shiftToday(402));
        await submit(user);

        expect(
            await screen.findByText(
                "A data de check-in deve ser de no máximo 1 ano a partir de hoje.",
            ),
        ).toBeInTheDocument();
        expect(router.push).not.toHaveBeenCalled();
    });

    it("shows the count errors next to the fields", async () => {
        const { user } = renderWithUser(<SearchForm />);

        await typeValue(user, "Adultos", "1");
        await typeValue(user, "Quartos", "2");
        await submit(user);

        expect(
            await screen.findByText("Informe ao menos um hóspede por quarto."),
        ).toBeInTheDocument();
        expect(router.push).not.toHaveBeenCalled();
    });

    it("starts from the given values", () => {
        renderWithUser(
            <SearchForm
                defaultValues={{
                    destination: "Gramado",
                    checkIn: "",
                    checkOut: "",
                    adults: 1,
                    children: 0,
                    rooms: 1,
                }}
            />,
        );

        expect(screen.getByLabelText("Destino")).toHaveValue("Gramado");
        expect(screen.getByLabelText("Adultos")).toHaveValue(1);
    });
});
