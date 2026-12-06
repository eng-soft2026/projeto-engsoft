"use client";

import dynamic from "next/dynamic";
import { List, Map as MapIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/button.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { searchMetricsClient as defaultMetricsClient } from "../search-metrics-client.js";
import { SearchResults } from "./search-results.jsx";

const SearchResultsMap = dynamic(
    () =>
        import("./search-results-map.jsx").then(
            (module) => module.SearchResultsMap,
        ),
    {
        ssr: false,
        loading: () => (
            <div className="flex h-[32rem] items-center justify-center">
                <Spinner />
            </div>
        ),
    },
);

export const RESULT_VIEWS = Object.freeze({ LIST: "list", MAP: "map" });

const VIEW_OPTIONS = [
    { value: RESULT_VIEWS.LIST, label: "Lista", icon: List },
    { value: RESULT_VIEWS.MAP, label: "Mapa", icon: MapIcon },
];

function ViewToggle({ view, onChange }) {
    return (
        <div
            role="group"
            aria-label="Modo de exibição"
            className="flex gap-2 self-start"
        >
            {VIEW_OPTIONS.map(({ value, label, icon: Icon }) => (
                <Button
                    key={value}
                    size="sm"
                    variant={view === value ? "primary" : "secondary"}
                    aria-pressed={view === value}
                    onClick={() => onChange(value)}
                >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                </Button>
            ))}
        </div>
    );
}

export function SearchResultsView({
    results,
    searchId,
    page,
    metricsClient = defaultMetricsClient,
}) {
    const [view, setView] = useState(RESULT_VIEWS.LIST);
    const hasResults = results.length > 0;
    const isMapView = hasResults && view === RESULT_VIEWS.MAP;

    return (
        <div className="flex flex-col gap-4">
            {hasResults && <ViewToggle view={view} onChange={setView} />}
            <div hidden={isMapView}>
                <SearchResults
                    results={results}
                    searchId={searchId}
                    page={page}
                    metricsClient={metricsClient}
                />
            </div>
            {isMapView && (
                <SearchResultsMap
                    results={results}
                    onSelectResult={(unitId) =>
                        metricsClient.recordClick(unitId, searchId)
                    }
                />
            )}
        </div>
    );
}
