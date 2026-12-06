"use client";

import { SearchX } from "lucide-react";
import { useEffect, useRef } from "react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { searchMetricsClient as defaultMetricsClient } from "../search-metrics-client.js";
import { SearchResultCard } from "./search-result-card.jsx";

export function SearchResults({
    results,
    searchId,
    page,
    metricsClient = defaultMetricsClient,
}) {
    const lastBatchKey = useRef(null);
    const unitIdsKey = results.map(({ unitId }) => unitId).join(",");

    useEffect(() => {
        const batchKey = `${searchId ?? ""}|${page}|${unitIdsKey}`;
        if (!unitIdsKey || lastBatchKey.current === batchKey) {
            return;
        }
        lastBatchKey.current = batchKey;
        metricsClient.recordImpressions(unitIdsKey.split(","), searchId);
    }, [metricsClient, unitIdsKey, searchId, page]);

    if (results.length === 0) {
        return (
            <EmptyState
                icon={SearchX}
                title="Nenhuma hospedagem encontrada"
                description="Tente outro destino, outras datas ou menos hóspedes."
            />
        );
    }

    return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((result) => (
                <li key={result.unitId}>
                    <SearchResultCard
                        result={result}
                        href={result.href}
                        onSelect={() =>
                            metricsClient.recordClick(result.unitId, searchId)
                        }
                    />
                </li>
            ))}
        </ul>
    );
}
