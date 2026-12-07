import { USER_ROLES } from "../../../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../../lib/route-params.js";
import {
    jsonError,
    jsonSuccess,
} from "../../../../../../lib/route-response.js";
import { requireRole } from "../../../../../../modules/auth/guards.js";
import { favoriteItemParamsSchema } from "../../../../../../schemas/favorite-schemas.js";
import { favoriteRoomListService } from "../../../../../../services/favorite-room-list-service.js";

export const DELETE = withRequestLogging(
    "/api/favorite-room-lists/[id]/items/[itemId]",
    async (request, context) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const { id, itemId } = await parseRouteParams(
                context,
                favoriteItemParamsSchema,
            );
            const result = await favoriteRoomListService.removeItem(
                customer,
                id,
                itemId,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
