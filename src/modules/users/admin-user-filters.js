import { paginationQuerySchema } from "../../schemas/pagination.js";
import { listAdminUsersQuerySchema } from "../../schemas/user-schemas.js";

export const ADMIN_USERS_PATH = "/admin/users";

export const ADMIN_USER_FILTER_FIELDS = Object.freeze(["q", "role"]);

function readFilterValue(field, value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    const result = listAdminUsersQuerySchema.shape[field].safeParse(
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

export function readAdminUserFilters(searchParams) {
    const filters = {};
    for (const field of ADMIN_USER_FILTER_FIELDS) {
        const value = readFilterValue(field, searchParams[field]);
        if (value !== undefined) {
            filters[field] = value;
        }
    }
    return filters;
}

export function readAdminUsersQuery(searchParams = {}) {
    return {
        filters: readAdminUserFilters(searchParams),
        ...readPage(searchParams.page),
    };
}

export function buildAdminUsersHref(filters = {}, page = 1) {
    const params = new URLSearchParams();
    for (const field of ADMIN_USER_FILTER_FIELDS) {
        if (filters[field]) {
            params.set(field, filters[field]);
        }
    }
    if (page > 1) {
        params.set("page", String(page));
    }
    const query = params.toString();
    return query ? `${ADMIN_USERS_PATH}?${query}` : ADMIN_USERS_PATH;
}
