import { listAuditLogsQuerySchema } from "../../schemas/audit-log-schemas.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";

export const ADMIN_AUDIT_PATH = "/admin/audit";

export const AUDIT_FILTER_FIELDS = Object.freeze([
    "actor",
    "action",
    "entity",
    "entityId",
    "result",
    "requestId",
    "from",
    "to",
]);

function readFilterValue(field, value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    const result = listAuditLogsQuerySchema.shape[field].safeParse(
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

export function readAdminAuditFilters(searchParams) {
    const filters = {};
    for (const field of AUDIT_FILTER_FIELDS) {
        const value = readFilterValue(field, searchParams[field]);
        if (value !== undefined) {
            filters[field] = value;
        }
    }
    if (filters.from && filters.to && filters.from > filters.to) {
        delete filters.to;
    }
    return filters;
}

export function readAdminAuditQuery(searchParams = {}) {
    return {
        filters: readAdminAuditFilters(searchParams),
        ...readPage(searchParams.page),
    };
}

export function buildAdminAuditHref(filters = {}, page = 1) {
    const params = new URLSearchParams();
    for (const field of AUDIT_FILTER_FIELDS) {
        if (filters[field]) {
            params.set(field, filters[field]);
        }
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query ? `${ADMIN_AUDIT_PATH}?${query}` : ADMIN_AUDIT_PATH;
}
