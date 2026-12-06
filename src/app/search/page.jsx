import { Card } from "../../components/ui/card.jsx";
import { FormError } from "../../components/ui/form-error.jsx";
import { Pagination } from "../../components/ui/pagination.jsx";
import { ValidationError } from "../../lib/errors.js";
import { getCurrentUser } from "../../modules/auth/guards.js";
import { SearchFilterChips } from "../../modules/search/components/search-filter-chips.jsx";
import { SearchFiltersPanel } from "../../modules/search/components/search-filters-panel.jsx";
import { SearchForm } from "../../modules/search/components/search-form.jsx";
import { SearchResultsView } from "../../modules/search/components/search-results-view.jsx";
import { SearchSortControl } from "../../modules/search/components/search-sort-control.jsx";
import {
    buildSearchFormValues,
    buildSearchPageHref,
    formatResultCount,
    parseSearchParams,
} from "../../modules/search/search-query.js";
import {
    buildActiveFilterChips,
    buildClearFiltersHref,
    pickPanelFilters,
} from "../../modules/search/search-filters.js";
import { presentSearchResult } from "../../modules/search/search-result-presenter.js";
import { amenityService } from "../../services/amenity-service.js";
import { searchService } from "../../services/search-service.js";

export const metadata = { title: "Resultados da busca | Reserva de Hotéis" };

async function runSearch(query, pagination) {
    try {
        const user = await getCurrentUser();
        const result = await searchService.search(query, pagination, {
            user,
        });
        return { result, error: null };
    } catch (error) {
        if (error instanceof ValidationError) {
            return { result: null, error: error.message };
        }
        throw error;
    }
}

function loadFilterAmenities(query) {
    return query ? amenityService.listGlobalAmenities() : [];
}

export default async function SearchPage({ searchParams }) {
    const parsed = parseSearchParams(await searchParams);
    const [{ result, error }, amenities] = await Promise.all([
        parsed.error
            ? { result: null, error: parsed.error }
            : runSearch(parsed.query, parsed.pagination),
        loadFilterAmenities(parsed.query),
    ]);
    const results =
        result?.items.map((card) => presentSearchResult(card, parsed.query)) ??
        [];
    const chips = buildActiveFilterChips(parsed.query, amenities);

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <section
                aria-labelledby="search-title"
                className="flex flex-col gap-4"
            >
                <h1
                    id="search-title"
                    className="text-foreground text-2xl font-semibold"
                >
                    Resultados da busca
                </h1>
                <Card>
                    <SearchForm
                        defaultValues={buildSearchFormValues(parsed.query)}
                        filters={pickPanelFilters(parsed.query)}
                    />
                </Card>
            </section>
            <FormError message={error} />
            <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[16rem_1fr]">
                {parsed.query && (
                    <SearchFiltersPanel
                        key={buildSearchPageHref(parsed.query)}
                        query={parsed.query}
                        amenities={amenities}
                        activeCount={chips.length}
                    />
                )}
                {result && (
                    <section
                        aria-label="Hospedagens encontradas"
                        className="flex min-w-0 flex-col gap-4"
                    >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <p className="text-muted-foreground text-sm sm:pt-7">
                                {formatResultCount(result.total)}
                            </p>
                            <SearchSortControl
                                key={buildSearchPageHref(parsed.query)}
                                query={parsed.query}
                            />
                        </div>
                        <SearchFilterChips
                            chips={chips}
                            clearHref={buildClearFiltersHref(parsed.query)}
                        />
                        <SearchResultsView
                            results={results}
                            searchId={result.searchId}
                            page={result.page}
                        />
                        <Pagination
                            page={result.page}
                            pageSize={result.pageSize}
                            total={result.total}
                            buildHref={(page) =>
                                buildSearchPageHref(parsed.query, {
                                    page,
                                    pageSize: result.pageSize,
                                })
                            }
                        />
                    </section>
                )}
            </div>
        </div>
    );
}
