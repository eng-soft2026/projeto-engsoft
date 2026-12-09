import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { requireAuth } from "../../../../modules/auth/guards.js";
import { inAppNotificationService } from "../../../../services/in-app-notification-service.js";

export const POST = withRequestLogging(
    "/api/notifications/read-all",
    async (request) => {
        try {
            const user = await requireAuth();
            return jsonSuccess(
                await inAppNotificationService.markAllAsRead(user.id),
            );
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
