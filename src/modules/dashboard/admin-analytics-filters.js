import { analyticsPeriodQuerySchema } from "../../schemas/manager-dashboard-schemas.js";

export const ADMIN_ANALYTICS_PATH = "/admin/analytics";

function readText(value) {
    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }
    return value.trim();
}

export function readAdminAnalyticsQuery(searchParams = {}) {
    const result = analyticsPeriodQuerySchema.safeParse({
        from: readText(searchParams.from),
        to: readText(searchParams.to),
    });
    if (!result.success) {
        return {
            filters: {},
            periodError: result.error.issues[0].message,
        };
    }
    return { filters: result.data };
}
