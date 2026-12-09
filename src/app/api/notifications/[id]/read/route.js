import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { requireAuth } from "../../../../../modules/auth/guards.js";
import { notificationParamsSchema } from "../../../../../schemas/notification-schemas.js";
import { inAppNotificationService } from "../../../../../services/in-app-notification-service.js";

export const POST = withRequestLogging(
    "/api/notifications/[id]/read",
    async (request, context) => {
        try {
            const user = await requireAuth();
            const { id } = await parseRouteParams(
                context,
                notificationParamsSchema,
            );
            return jsonSuccess(
                await inAppNotificationService.markAsRead(user.id, id),
            );
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
