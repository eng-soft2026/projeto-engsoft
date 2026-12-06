import { Card } from "../../components/ui/card.jsx";
import { FormError } from "../../components/ui/form-error.jsx";
import { Pagination } from "../../components/ui/pagination.jsx";
import { ValidationError } from "../../lib/errors.js";
import { getCurrentUser } from "../../modules/auth/guards.js";
import { SearchForm } from "../../modules/search/components/search-form.jsx";
import { SearchResults } from "../../modules/search/components/search-results.jsx";
import {
    buildSearchFormValues,
    buildSearchPageHref,
    formatResultCount,
    parseSearchParams,
} from "../../modules/search/search-query.js";
import { presentSearchResult } from "../../modules/search/search-result-presenter.js";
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

export default async function SearchPage({ searchParams }) {
    const parsed = parseSearchParams(await searchParams);
    const { result, error } = parsed.error
        ? { result: null, error: parsed.error }
        : await runSearch(parsed.query, parsed.pagination);
    const results =
        result?.items.map((card) => presentSearchResult(card, parsed.query)) ??
        [];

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
                    />
                </Card>
            </section>
            <FormError message={error} />
            {result && (
                <section
                    aria-label="Hospedagens encontradas"
                    className="flex flex-col gap-4"
                >
                    <p className="text-muted-foreground text-sm">
                        {formatResultCount(result.total)}
                    </p>
                    <SearchResults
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
    );
}
