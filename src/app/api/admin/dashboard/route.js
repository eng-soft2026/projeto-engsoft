import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { adminDashboardService } from "../../../../services/admin-dashboard-service.js";

export const GET = withRequestLogging(
    "/api/admin/dashboard",
    async (request) => {
        try {
            await requireRole([USER_ROLES.ADMIN]);
            const dashboard = await adminDashboardService.getDashboard();
            return jsonSuccess(dashboard);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
