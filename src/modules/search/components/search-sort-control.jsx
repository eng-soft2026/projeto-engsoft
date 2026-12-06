"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { SEARCH_SORTS } from "../../../constants/search.js";
import { requestBrowserLocation } from "../browser-location.js";
import {
    buildSortOptions,
    buildSortedSearchHref,
    hasSearchOrigin,
    readSearchSort,
} from "../search-sort.js";

const LOCATION_MESSAGES = Object.freeze({
    loading: "Obtendo sua localização...",
    failed: "Para ordenar por distância, permita o acesso à sua localização.",
    unsupported:
        "Seu navegador não permite obter a localização para ordenar por distância.",
});

const PRICE_SORT_HINT = "Informe as datas da estadia para ordenar por preço.";

export function SearchSortControl({ query }) {
    const router = useRouter();
    const [status, setStatus] = useState(null);
    const hasDates = Boolean(query.checkIn);

    function goToSort(sort, origin) {
        setStatus(null);
        router.push(buildSortedSearchHref(query, sort, origin));
    }

    function changeSort(event) {
        const sort = event.target.value;
        if (sort !== SEARCH_SORTS.DISTANCE || hasSearchOrigin(query)) {
            goToSort(sort);
            return;
        }
        requestBrowserLocation({
            onStart: () => setStatus("loading"),
            onSuccess: (origin) => goToSort(sort, origin),
            onError: setStatus,
        });
    }

    return (
        <div className="flex flex-col gap-1 sm:w-64">
            <FormField
                label="Ordenar por"
                hint={hasDates ? undefined : PRICE_SORT_HINT}
            >
                <Select
                    name="sort"
                    value={readSearchSort(query)}
                    options={buildSortOptions(query)}
                    onChange={changeSort}
                />
            </FormField>
            <p role="status" className="text-muted-foreground text-xs">
                {status ? LOCATION_MESSAGES[status] : ""}
            </p>
        </div>
    );
}
