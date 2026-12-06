import { act, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchResultsView } from "../../../src/modules/search/components/search-results-view.jsx";
import { renderWithUser } from "../../helpers/render.jsx";
import {
    FIRST_UNIT_ID,
    SEARCH_ID,
    SECOND_UNIT_ID,
    buildSearchResult,
} from "./search-result-fixtures.js";

const { markers } = vi.hoisted(() => ({ markers: [] }));

vi.mock("next/dynamic", async () => {
    const mapModule =
        await import("../../../src/modules/search/components/search-results-map.jsx");
    return { default: () => mapModule.SearchResultsMap };
});
vi.mock("next/link", () => ({
    default: function MockLink({ href, onClick, children, ...props }) {
        function handleClick(event) {
            event.preventDefault();
            onClick?.(event);
        }
        return (
            <a href={href} onClick={handleClick} {...props}>
                {children}
            </a>
        );
    },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("leaflet/dist/leaflet.css", () => ({}));
vi.mock("leaflet", () => ({ divIcon: vi.fn(() => ({})) }));
vi.mock("react-leaflet", () => ({
    MapContainer: ({ children }) => <div data-testid="map">{children}</div>,
    TileLayer: () => null,
    Marker: (props) => {
        markers.push(props);
        return <span data-testid="marker">{props.title}</span>;
    },
}));

function createMetricsClient() {
    return { recordImpressions: vi.fn(), recordClick: vi.fn() };
}

const LOCATED = buildSearchResult({
    location: {
        neighborhood: "Gonzaga",
        city: "Santos",
        state: "SP",
        latitude: "-23.967000",
        longitude: "-46.333000",
    },
});
const WITHOUT_LOCATION = buildSearchResult({
    unitId: SECOND_UNIT_ID,
    unitName: "Unidade Praia",
    hotel: { id: "hotel-2", name: "Hotel Sem Mapa", category: "3 estrelas" },
    href: `/units/${SECOND_UNIT_ID}`,
});

function renderView(results, metricsClient = createMetricsClient()) {
    return {
        metricsClient,
        ...renderWithUser(
            <SearchResultsView
                results={results}
                searchId={SEARCH_ID}
                page={1}
                metricsClient={metricsClient}
            />,
        ),
    };
}

describe("SearchResultsView", () => {
    afterEach(() => {
        markers.length = 0;
    });

    it("starts in the list view", () => {
        renderView([LOCATED, WITHOUT_LOCATION]);

        expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getAllByRole("listitem")).toHaveLength(2);
        expect(screen.queryByTestId("map")).not.toBeInTheDocument();
    });

    it("keeps a result without coordinates in the list but off the map", async () => {
        const { user } = renderView([LOCATED, WITHOUT_LOCATION]);

        expect(screen.getByText("Hotel Sem Mapa")).toBeVisible();

        await user.click(screen.getByRole("button", { name: "Mapa" }));

        expect(screen.getByRole("button", { name: "Mapa" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        const map = screen.getByTestId("map");
        expect(within(map).getAllByTestId("marker")).toHaveLength(1);
        expect(map).toHaveTextContent("Hotel Atlântico - Unidade Centro");
        expect(map).not.toHaveTextContent("Hotel Sem Mapa");
        expect(screen.queryByRole("list")).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Lista" }));

        expect(screen.queryByTestId("map")).not.toBeInTheDocument();
        expect(screen.getByText("Hotel Sem Mapa")).toBeVisible();
    });

    it("records impressions once across view switches", async () => {
        const { user, metricsClient } = renderView([LOCATED]);

        await user.click(screen.getByRole("button", { name: "Mapa" }));
        await user.click(screen.getByRole("button", { name: "Lista" }));

        expect(metricsClient.recordImpressions).toHaveBeenCalledTimes(1);
    });

    it("records the click from the map mini-card", async () => {
        const { user, metricsClient } = renderView([LOCATED]);
        await user.click(screen.getByRole("button", { name: "Mapa" }));

        act(() => markers.at(-1).eventHandlers.click());
        await user.click(screen.getByRole("link", { name: "Ver hospedagem" }));

        expect(metricsClient.recordClick).toHaveBeenCalledWith(
            FIRST_UNIT_ID,
            SEARCH_ID,
        );
    });

    it("hides the toggle without results", () => {
        renderView([]);

        expect(
            screen.queryByRole("group", { name: "Modo de exibição" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByText("Nenhuma hospedagem encontrada"),
        ).toBeInTheDocument();
    });
});
