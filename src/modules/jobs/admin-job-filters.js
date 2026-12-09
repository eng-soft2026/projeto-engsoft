import { listAdminJobsQuerySchema } from "../../schemas/job-schemas.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const ADMIN_JOBS_PATH = "/admin/jobs";

export const ADMIN_JOB_FILTER_FIELDS = Object.freeze(["status", "type"]);

function readFilterValue(field, value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    const result = listAdminJobsQuerySchema.shape[field].safeParse(
        value.trim(),
    );
    return result.success ? result.data : undefined;
}

function readPage(page) {
    const result = paginationQuerySchema.safeParse({ page });
    if (!result.success) {
        return paginationQuerySchema.parse({});
    }
    return result.data;
}

export function readAdminJobFilters(searchParams) {
    const filters = {};
    for (const field of ADMIN_JOB_FILTER_FIELDS) {
        const value = readFilterValue(field, searchParams[field]);
        if (value !== undefined) {
            filters[field] = value;
        }
    }
    return filters;
}

export function readAdminJobsQuery(searchParams = {}) {
    return {
        filters: readAdminJobFilters(searchParams),
        ...readPage(searchParams.page),
    };
}

export function buildAdminJobsHref(filters = {}, page = 1) {
    const params = new URLSearchParams();
    for (const field of ADMIN_JOB_FILTER_FIELDS) {
        if (filters[field]) {
            params.set(field, filters[field]);
        }
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query ? `${ADMIN_JOBS_PATH}?${query}` : ADMIN_JOBS_PATH;
}
