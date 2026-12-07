import { managerDashboardQuerySchema } from "../../schemas/manager-dashboard-schemas.js";

export const MANAGER_DASHBOARD_PATH = "/manager";

const ID_FILTER_FIELDS = Object.freeze(["hotelId", "unitId", "roomTypeId"]);

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

function readIdFilters(searchParams) {
    const filters = {};
    for (const field of ID_FILTER_FIELDS) {
        const value = readText(searchParams[field]);
        if (
            value &&
            managerDashboardQuerySchema.safeParse({ [field]: value }).success
        ) {
            filters[field] = value;
        }
    }
    return filters;
}

function readPeriod(searchParams) {
    const from = readText(searchParams.from);
    const to = readText(searchParams.to);
    if (!from && !to) {
        return { period: {} };
    }
    const result = managerDashboardQuerySchema.safeParse({ from, to });
    if (!result.success) {
        return { period: {}, periodError: result.error.issues[0].message };
    }
    return { period: { from, to } };
}

export function readManagerDashboardQuery(searchParams = {}) {
    const { period, periodError } = readPeriod(searchParams);
    return {
        filters: { ...readIdFilters(searchParams), ...period },
        periodError,
    };
}

function hasOption(options, id) {
    return options.some((option) => option.id === id);
}

export function restrictFiltersToOptions(
    filters,
    { hotels = [], units = [], roomTypes = [] },
) {
    const { hotelId, unitId, roomTypeId, ...period } = filters;
    if (!hotelId || !hasOption(hotels, hotelId)) {
        return period;
    }
    return {
        hotelId,
        ...(unitId && hasOption(units, unitId) && { unitId }),
        ...(roomTypeId && hasOption(roomTypes, roomTypeId) && { roomTypeId }),
        ...period,
    };
}
