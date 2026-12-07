import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    addFavoriteRoomSchema,
    favoriteListParamsSchema,
} from "../../../../../schemas/favorite-schemas.js";
import { favoriteRoomListService } from "../../../../../services/favorite-room-list-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/favorite-room-lists/[id]/items",
    async (request, context) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const { id } = await parseRouteParams(
                context,
                favoriteListParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(addFavoriteRoomSchema, body);
            const result = await favoriteRoomListService.addRoom(
                customer,
                id,
                input,
            );
            return jsonSuccess(result, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
