import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchSortControl } from "../../../src/modules/search/components/search-sort-control.jsx";
import { parseSearchParams } from "../../../src/modules/search/search-query.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { push: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

const BASE_URL = "/search?q=Gramado&adults=1&children=0&rooms=1";
const DATED = {
    q: "Gramado",
    checkIn: "2027-01-05",
    checkOut: "2027-01-10",
};

function readHref(href) {
    const url = new URL(href, "http://localhost");
    return {
        path: url.pathname,
        params: Object.fromEntries(url.searchParams),
    };
}

function renderControl(params = { q: "Gramado" }) {
    return renderWithUser(
        <SearchSortControl query={parseSearchParams(params).query} />,
    );
}

function getSortSelect() {
    return screen.getByLabelText("Ordenar por");
}

function mockGeolocation(implementation) {
    Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: { getCurrentPosition: vi.fn(implementation) },
    });
}

describe("SearchSortControl", () => {
    afterEach(() => {
        vi.clearAllMocks();
        delete navigator.geolocation;
    });

    it("selects relevance by default", () => {
        renderControl();

        expect(getSortSelect()).toHaveValue("relevance");
    });

    it("shows the sort from the URL", () => {
        renderControl({ q: "Gramado", sort: "rating" });

        expect(getSortSelect()).toHaveValue("rating");
    });

    it("puts the chosen sort in the URL", async () => {
        const { user } = renderControl(DATED);

        await user.selectOptions(getSortSelect(), "price_asc");

        expect(readHref(router.push.mock.calls[0][0])).toEqual(
            readHref(
                "/search?q=Gramado&checkIn=2027-01-05&checkOut=2027-01-10&adults=1&children=0&rooms=1&sort=price_asc",
            ),
        );
    });

    it("disables price sorts without dates and explains why", () => {
        renderControl();

        expect(
            screen.getByRole("option", { name: "Menor preço" }),
        ).toBeDisabled();
        expect(
            screen.getByRole("option", { name: "Maior preço" }),
        ).toBeDisabled();
        expect(
            screen.getByText(
                "Informe as datas da estadia para ordenar por preço.",
            ),
        ).toBeInTheDocument();
    });

    it("sorts by distance from the browser location", async () => {
        mockGeolocation((onSuccess) =>
            onSuccess({
                coords: { latitude: -23.55052, longitude: -46.63331 },
            }),
        );
        const { user } = renderControl();

        await user.selectOptions(getSortSelect(), "distance");

        expect(readHref(router.push.mock.calls[0][0])).toEqual(
            readHref(`${BASE_URL}&lat=-23.551&lng=-46.633&sort=distance`),
        );
    });

    it("shows a message when the location permission is denied", async () => {
        mockGeolocation((onSuccess, onError) => onError({ code: 1 }));
        const { user } = renderControl();

        await user.selectOptions(getSortSelect(), "distance");

        expect(screen.getByRole("status")).toHaveTextContent(
            "Para ordenar por distância, permita o acesso à sua localização.",
        );
        expect(router.push).not.toHaveBeenCalled();
        expect(getSortSelect()).toHaveValue("relevance");
    });

    it("shows a message when the browser has no geolocation", async () => {
        const { user } = renderControl();

        await user.selectOptions(getSortSelect(), "distance");

        expect(screen.getByRole("status")).toHaveTextContent(
            "Seu navegador não permite obter a localização para ordenar por distância.",
        );
        expect(router.push).not.toHaveBeenCalled();
    });

    it("reuses the origin already in the URL", async () => {
        mockGeolocation(() => {});
        const { user } = renderControl({
            q: "Gramado",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "10",
        });

        await user.selectOptions(getSortSelect(), "distance");

        expect(navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
        expect(readHref(router.push.mock.calls[0][0])).toEqual(
            readHref(
                `${BASE_URL}&lat=-23.55&lng=-46.633&radiusKm=10&sort=distance`,
            ),
        );
    });
});
