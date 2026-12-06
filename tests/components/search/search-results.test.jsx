import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SearchResults } from "../../../src/modules/search/components/search-results.jsx";
import { renderWithUser } from "../../helpers/render.jsx";
import {
    FIRST_UNIT_ID,
    SEARCH_ID,
    SECOND_UNIT_ID,
    buildSearchResult,
} from "./search-result-fixtures.js";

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

function createMetricsClient() {
    return { recordImpressions: vi.fn(), recordClick: vi.fn() };
}

const RESULTS = [
    buildSearchResult(),
    buildSearchResult({
        unitId: SECOND_UNIT_ID,
        unitName: "Unidade Praia",
        href: `/units/${SECOND_UNIT_ID}`,
    }),
];

describe("SearchResults", () => {
    it("records the impressions once per page", () => {
        const metricsClient = createMetricsClient();
        const { rerender } = renderWithUser(
            <SearchResults
                results={RESULTS}
                searchId={SEARCH_ID}
                page={1}
                metricsClient={metricsClient}
            />,
        );
        rerender(
            <SearchResults
                results={[...RESULTS]}
                searchId={SEARCH_ID}
                page={1}
                metricsClient={metricsClient}
            />,
        );

        expect(metricsClient.recordImpressions).toHaveBeenCalledTimes(1);
        expect(metricsClient.recordImpressions).toHaveBeenCalledWith(
            [FIRST_UNIT_ID, SECOND_UNIT_ID],
            SEARCH_ID,
        );
    });

    it("records a new batch for another page", () => {
        const metricsClient = createMetricsClient();
        const { rerender } = renderWithUser(
            <SearchResults
                results={RESULTS}
                searchId={SEARCH_ID}
                page={1}
                metricsClient={metricsClient}
            />,
        );
        rerender(
            <SearchResults
                results={[buildSearchResult({ unitId: SECOND_UNIT_ID })]}
                searchId={null}
                page={2}
                metricsClient={metricsClient}
            />,
        );

        expect(metricsClient.recordImpressions).toHaveBeenCalledTimes(2);
        expect(metricsClient.recordImpressions).toHaveBeenLastCalledWith(
            [SECOND_UNIT_ID],
            null,
        );
    });

    it("records the click without blocking the navigation", async () => {
        const metricsClient = createMetricsClient();
        const { user } = renderWithUser(
            <SearchResults
                results={RESULTS}
                searchId={SEARCH_ID}
                page={1}
                metricsClient={metricsClient}
            />,
        );
        await user.click(screen.getAllByRole("link")[1]);

        expect(metricsClient.recordClick).toHaveBeenCalledWith(
            SECOND_UNIT_ID,
            SEARCH_ID,
        );
    });

    it("shows the empty state without results", () => {
        const metricsClient = createMetricsClient();
        renderWithUser(
            <SearchResults
                results={[]}
                searchId={null}
                page={1}
                metricsClient={metricsClient}
            />,
        );

        expect(
            screen.getByText("Nenhuma hospedagem encontrada"),
        ).toBeInTheDocument();
        expect(metricsClient.recordImpressions).not.toHaveBeenCalled();
    });
});
