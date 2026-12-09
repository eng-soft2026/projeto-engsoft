import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireAuth } from "../../../modules/auth/guards.js";
import { notificationQuerySchema } from "../../../schemas/notification-schemas.js";
import { inAppNotificationService } from "../../../services/in-app-notification-service.js";

export const GET = withRequestLogging("/api/notifications", async (request) => {
    try {
        const user = await requireAuth();
        const { searchParams } = new URL(request.url);
        const query = parseWithSchema(
            notificationQuerySchema,
            Object.fromEntries(searchParams),
        );
        return jsonSuccess(
            await inAppNotificationService.listNotifications(user.id, query),
        );
    } catch (error) {
        return jsonError(error, request);
    }
});
