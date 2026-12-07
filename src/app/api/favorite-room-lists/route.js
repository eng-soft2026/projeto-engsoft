import { USER_ROLES } from "../../../constants/user-roles.js";
import { readJsonBody } from "../../../lib/request-body.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { createFavoriteListSchema } from "../../../schemas/favorite-schemas.js";
import { favoriteRoomListService } from "../../../services/favorite-room-list-service.js";

const CREATED_STATUS = 201;

export const GET = withRequestLogging(
    "/api/favorite-room-lists",
    async (request) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const result = await favoriteRoomListService.listLists(customer);
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);

export const POST = withRequestLogging(
    "/api/favorite-room-lists",
    async (request) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createFavoriteListSchema, body);
            const result = await favoriteRoomListService.createList(
                customer,
                input,
            );
            return jsonSuccess(result, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
