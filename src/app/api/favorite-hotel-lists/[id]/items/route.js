import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    addFavoriteHotelSchema,
    favoriteListParamsSchema,
} from "../../../../../schemas/favorite-schemas.js";
import { favoriteHotelListService } from "../../../../../services/favorite-hotel-list-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/favorite-hotel-lists/[id]/items",
    async (request, context) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const { id } = await parseRouteParams(
                context,
                favoriteListParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(addFavoriteHotelSchema, body);
            const result = await favoriteHotelListService.addHotel(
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
