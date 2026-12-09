import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { managerDashboardQuerySchema } from "../../../../schemas/manager-dashboard-schemas.js";
import { analyticsService } from "../../../../services/analytics-service.js";

export const GET = withRequestLogging(
    "/api/manager/analytics",
    async (request) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                managerDashboardQuerySchema,
                Object.fromEntries(searchParams),
            );
            const analytics = await analyticsService.getAnalytics(
                manager,
                query,
            );
            return jsonSuccess(analytics);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
