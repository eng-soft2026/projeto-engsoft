import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    SearchFiltersForm,
    SearchFiltersPanel,
} from "../../../src/modules/search/components/search-filters-panel.jsx";
import { parseSearchParams } from "../../../src/modules/search/search-query.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { push: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

const AMENITY_ID = "11111111-1111-4111-8111-111111111111";
const AMENITIES = [{ id: AMENITY_ID, name: "Piscina" }];
const BASE_URL = "/search?q=Gramado&adults=1&children=0&rooms=1";
const DATED = "q=Gramado&checkIn=2027-01-05&checkOut=2027-01-10";

function parseQuery(params) {
    return parseSearchParams(params).query;
}

function renderForm(params = { q: "Gramado" }, props = {}) {
    return renderWithUser(
        <SearchFiltersForm
            query={parseQuery(params)}
            amenities={AMENITIES}
            {...props}
        />,
    );
}

function apply(user, container = screen) {
    return user.click(
        container.getByRole("button", { name: "Aplicar filtros" }),
    );
}

function mockGeolocation(implementation) {
    Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: { getCurrentPosition: vi.fn(implementation) },
    });
}

describe("SearchFiltersForm", () => {
    afterEach(() => {
        vi.clearAllMocks();
        delete navigator.geolocation;
    });

    it("puts the chosen filters in the URL", async () => {
        const onApplied = vi.fn();
        const { user } = renderForm({ q: "Gramado" }, { onApplied });

        await user.selectOptions(screen.getByLabelText("Nota mínima"), "4");
        await user.click(screen.getByLabelText("Piscina"));
        await user.click(screen.getByLabelText("Quarto acessível"));
        await user.click(screen.getByLabelText("Aceita pets"));
        await user.click(screen.getByLabelText("King"));
        await user.type(screen.getByLabelText("Área mínima"), "20");
        await user.type(screen.getByLabelText("Área máxima"), "40");
        await apply(user);

        expect(router.push).toHaveBeenCalledWith(
            `${BASE_URL}&minRating=4&amenityIds=${AMENITY_ID}&accessible=true&acceptsPets=true&bedTypes=KING&minArea=20&maxArea=40`,
        );
        expect(onApplied).toHaveBeenCalled();
    });

    it("disables the price without stay dates", () => {
        renderForm();

        expect(screen.getByLabelText("Preço mínimo")).toBeDisabled();
        expect(screen.getByLabelText("Preço máximo")).toBeDisabled();
        expect(
            screen.getByText(
                "Informe as datas da estadia para filtrar por preço.",
            ),
        ).toBeInTheDocument();
    });

    it("filters by price with stay dates", async () => {
        const { user } = renderForm(
            Object.fromEntries(new URLSearchParams(DATED)),
        );

        await user.type(screen.getByLabelText("Preço mínimo"), "200");
        await user.type(screen.getByLabelText("Preço máximo"), "900");
        await apply(user);

        expect(router.push).toHaveBeenCalledWith(
            `/search?${DATED}&adults=1&children=0&rooms=1&minPrice=200&maxPrice=900`,
        );
    });

    it("starts from the filters in the URL", () => {
        renderForm({
            q: "Gramado",
            minRating: "3",
            amenityIds: AMENITY_ID,
            bedTypes: "DOUBLE",
            minArea: "25",
        });

        expect(screen.getByLabelText("Nota mínima")).toHaveValue("3");
        expect(screen.getByLabelText("Piscina")).toBeChecked();
        expect(screen.getByLabelText("Casal")).toBeChecked();
        expect(screen.getByLabelText("King")).not.toBeChecked();
        expect(screen.getByLabelText("Área mínima")).toHaveValue(25);
    });

    it("removes a filter that was unchecked", async () => {
        const { user } = renderForm({ q: "Gramado", accessible: "true" });

        await user.click(screen.getByLabelText("Quarto acessível"));
        await apply(user);

        expect(router.push).toHaveBeenCalledWith(BASE_URL);
    });

    it("filters by distance from the rounded browser location", async () => {
        mockGeolocation((onSuccess) =>
            onSuccess({
                coords: { latitude: -23.550519, longitude: -46.633309 },
            }),
        );
        const { user } = renderForm();

        expect(screen.getByLabelText("Raio de distância")).toBeDisabled();
        await user.click(
            screen.getByRole("button", { name: "Usar minha localização" }),
        );
        expect(screen.getByRole("status")).toHaveTextContent(
            "Localização definida.",
        );
        await user.selectOptions(
            screen.getByLabelText("Raio de distância"),
            "10",
        );
        await apply(user);

        expect(router.push).toHaveBeenCalledWith(
            `${BASE_URL}&lat=-23.551&lng=-46.633&radiusKm=10`,
        );
    });

    it("tells when the location is not available", async () => {
        mockGeolocation((_, onError) => onError(new Error("denied")));
        const { user } = renderForm();

        await user.click(
            screen.getByRole("button", { name: "Usar minha localização" }),
        );

        expect(screen.getByRole("status")).toHaveTextContent(
            "Não foi possível obter sua localização.",
        );
        expect(screen.getByLabelText("Raio de distância")).toBeDisabled();
    });

    it("removes the location", async () => {
        const { user } = renderForm({
            q: "Gramado",
            lat: "-23.55",
            lng: "-46.633",
            radiusKm: "25",
        });

        await user.click(
            screen.getByRole("button", { name: "Remover localização" }),
        );
        await apply(user);

        expect(router.push).toHaveBeenCalledWith(BASE_URL);
    });
});

describe("SearchFiltersPanel", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    function renderPanel() {
        return renderWithUser(
            <SearchFiltersPanel
                query={parseQuery({ q: "Gramado", minRating: "4" })}
                amenities={AMENITIES}
                activeCount={1}
            />,
        );
    }

    it("opens the filters in a drawer on mobile and closes it after applying", async () => {
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Filtros (1)" }));
        const drawer = screen.getByRole("dialog", { name: "Filtros" });
        await user.click(within(drawer).getByLabelText("Aceita pets"));
        await apply(user, within(drawer));

        expect(router.push).toHaveBeenCalledWith(
            `${BASE_URL}&minRating=4&acceptsPets=true`,
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("closes the drawer with Escape and the close button", async () => {
        const { user } = renderPanel();
        const openButton = screen.getByRole("button", { name: "Filtros (1)" });

        await user.click(openButton);
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(openButton).toHaveFocus();

        await user.click(openButton);
        await user.click(screen.getByRole("button", { name: "Fechar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(router.push).not.toHaveBeenCalled();
    });

    it("shows the filters beside the results on desktop", () => {
        renderPanel();

        expect(
            screen.getByRole("complementary", { name: "Filtros" }),
        ).toBeInTheDocument();
    });
});
