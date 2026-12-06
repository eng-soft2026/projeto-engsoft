import { paginationQuerySchema } from "../../schemas/pagination.js";
import { searchQuerySchema } from "../../schemas/search-schemas.js";
import { SEARCH_FORM_DEFAULT_VALUES } from "./search-form-schema.js";
export { buildSearchPageHref } from "./search-href.js";

function readFirstValue(value) {
    return Array.isArray(value) ? value[0] : value;
}

function normalizeParams(searchParams) {
    const entries =
        searchParams instanceof URLSearchParams
            ? [...searchParams.entries()]
            : Object.entries(searchParams ?? {});
    return Object.fromEntries(
        entries.map(([name, value]) => [name, readFirstValue(value)]),
    );
}

function readFirstIssueMessage(result) {
    return result.error.issues[0].message;
}

export function parseSearchParams(searchParams) {
    const params = normalizeParams(searchParams);
    const queryResult = searchQuerySchema.safeParse(params);
    if (!queryResult.success) {
        return {
            query: null,
            pagination: null,
            error: readFirstIssueMessage(queryResult),
        };
    }
    const paginationResult = paginationQuerySchema.safeParse(params);
    if (!paginationResult.success) {
        return {
            query: null,
            pagination: null,
            error: readFirstIssueMessage(paginationResult),
        };
    }
    return {
        query: queryResult.data,
        pagination: paginationResult.data,
        error: null,
    };
}

export function buildSearchFormValues(query) {
    if (!query) {
        return SEARCH_FORM_DEFAULT_VALUES;
    }
    return {
        destination: query.q ?? "",
        checkIn: query.checkIn ?? "",
        checkOut: query.checkOut ?? "",
        adults: query.adults,
        children: query.children,
        rooms: query.rooms,
    };
}

export function formatResultCount(total) {
    return total === 1
        ? "1 hospedagem encontrada"
        : `${total} hospedagens encontradas`;
}
