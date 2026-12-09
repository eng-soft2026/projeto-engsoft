import { USER_ROLES } from "../../../constants/user-roles.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError } from "../../../lib/route-response.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { metricsService } from "../../../services/metrics-service.js";

export const GET = withRequestLogging("/api/metrics", async (request) => {
    try {
        await requireRole([USER_ROLES.ADMIN]);
        const { contentType, body } = await metricsService.renderMetrics();
        return new Response(body, {
            status: 200,
            headers: {
                "content-type": contentType,
                "cache-control": "no-store",
            },
        });
    } catch (error) {
        return jsonError(error, request);
    }
});
