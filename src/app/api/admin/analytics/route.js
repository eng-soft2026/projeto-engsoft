import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { analyticsPeriodQuerySchema } from "../../../../schemas/manager-dashboard-schemas.js";
import { adminAnalyticsService } from "../../../../services/admin-analytics-service.js";

export const GET = withRequestLogging(
    "/api/admin/analytics",
    async (request) => {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                analyticsPeriodQuerySchema,
                Object.fromEntries(searchParams),
            );
            return jsonSuccess(
                await adminAnalyticsService.getAnalytics(admin, query),
            );
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
