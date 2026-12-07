import { USER_ROLES } from "../../../constants/user-roles.js";
import { readJsonBody } from "../../../lib/request-body.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { createFavoriteListSchema } from "../../../schemas/favorite-schemas.js";
import { favoriteHotelListService } from "../../../services/favorite-hotel-list-service.js";

const CREATED_STATUS = 201;

export const GET = withRequestLogging(
    "/api/favorite-hotel-lists",
    async (request) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const result = await favoriteHotelListService.listLists(customer);
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);

export const POST = withRequestLogging(
    "/api/favorite-hotel-lists",
    async (request) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createFavoriteListSchema, body);
            const result = await favoriteHotelListService.createList(
                customer,
                input,
            );
            return jsonSuccess(result, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
