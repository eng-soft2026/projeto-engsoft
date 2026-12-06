import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchResultsMap } from "../../../src/modules/search/components/search-results-map.jsx";
import { OSM_TILE_URL } from "../../../src/modules/units/components/unit-location-map.jsx";
import { renderWithUser } from "../../helpers/render.jsx";
import {
    FIRST_UNIT_ID,
    SECOND_UNIT_ID,
    buildSearchResult,
} from "./search-result-fixtures.js";

const { markers, tileLayerProps, mapProps } = vi.hoisted(() => ({
    markers: [],
    tileLayerProps: { current: null },
    mapProps: { current: null },
}));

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
    MapContainer: ({ children, ...props }) => {
        mapProps.current = props;
        return <div data-testid="map">{children}</div>;
    },
    TileLayer: (props) => {
        tileLayerProps.current = props;
        return null;
    },
    Marker: (props) => {
        markers.push(props);
        return null;
    },
}));

const LOCATED = buildSearchResult({
    location: {
        neighborhood: "Gonzaga",
        city: "Santos",
        state: "SP",
        latitude: "-23.967000",
        longitude: "-46.333000",
    },
    rating: { average: 4.5, count: 2 },
});
const WITHOUT_LOCATION = buildSearchResult({
    unitId: SECOND_UNIT_ID,
    unitName: "Unidade Praia",
    hotel: { id: "hotel-2", name: "Hotel Sem Mapa", category: "3 estrelas" },
    href: `/units/${SECOND_UNIT_ID}`,
});

function latestMarkers() {
    const keys = new Set();
    return markers
        .slice()
        .reverse()
        .filter((marker) => {
            if (keys.has(marker.title)) {
                return false;
            }
            keys.add(marker.title);
            return true;
        });
}

function clickMarker(marker) {
    act(() => marker.eventHandlers.click());
}

describe("SearchResultsMap", () => {
    afterEach(() => {
        markers.length = 0;
        vi.clearAllMocks();
    });

    it("renders markers only for results with coordinates", () => {
        renderWithUser(
            <SearchResultsMap
                results={[LOCATED, WITHOUT_LOCATION]}
                onSelectResult={vi.fn()}
            />,
        );

        const rendered = latestMarkers();
        expect(rendered).toHaveLength(1);
        expect(rendered[0].position).toEqual([-23.967, -46.333]);
        expect(rendered[0].title).toBe("Hotel Atlântico - Unidade Centro");
        expect(mapProps.current.bounds).toEqual([
            [-23.967, -46.333],
            [-23.967, -46.333],
        ]);
        expect(
            screen.getByText(
                "1 hospedagem desta página não tem localização e aparece só na lista.",
            ),
        ).toBeInTheDocument();
    });

    it("shows the OSM tiles and attribution", () => {
        renderWithUser(
            <SearchResultsMap results={[LOCATED]} onSelectResult={vi.fn()} />,
        );

        expect(tileLayerProps.current.url).toBe(OSM_TILE_URL);
        expect(
            screen.getByRole("link", { name: "OpenStreetMap" }),
        ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    });

    it("opens the mini-card when a marker is clicked", async () => {
        const onSelectResult = vi.fn();
        const { user } = renderWithUser(
            <SearchResultsMap
                results={[LOCATED]}
                onSelectResult={onSelectResult}
            />,
        );
        expect(
            screen.queryByRole("article", { name: /Hospedagem selecionada/ }),
        ).not.toBeInTheDocument();

        clickMarker(latestMarkers()[0]);

        const card = screen.getByRole("article", {
            name: "Hospedagem selecionada: Hotel Atlântico",
        });
        expect(card).toHaveTextContent("Unidade Centro");
        expect(card).toHaveTextContent("4,5 (2 avaliações)");
        expect(card).toHaveTextContent("R$ 450,00 por noite");
        expect(screen.getByRole("img", { name: "Sem foto" })).toBeVisible();
        const link = screen.getByRole("link", { name: "Ver hospedagem" });
        expect(link).toHaveAttribute("href", `/units/${FIRST_UNIT_ID}`);

        await user.click(link);
        expect(onSelectResult).toHaveBeenCalledWith(FIRST_UNIT_ID);

        await user.click(screen.getByRole("button", { name: "Fechar" }));
        expect(
            screen.queryByRole("article", { name: /Hospedagem selecionada/ }),
        ).not.toBeInTheDocument();
    });

    it("asks for dates in the mini-card without a price", () => {
        renderWithUser(
            <SearchResultsMap
                results={[{ ...LOCATED, price: null }]}
                onSelectResult={vi.fn()}
            />,
        );

        clickMarker(latestMarkers()[0]);

        expect(
            screen.getByText("Informe as datas para ver o preço."),
        ).toBeInTheDocument();
    });

    it("shows an empty state when no result has coordinates", () => {
        renderWithUser(
            <SearchResultsMap
                results={[WITHOUT_LOCATION]}
                onSelectResult={vi.fn()}
            />,
        );

        expect(screen.queryByTestId("map")).not.toBeInTheDocument();
        expect(
            screen.getByText("Nenhuma hospedagem com localização"),
        ).toBeInTheDocument();
    });
});
