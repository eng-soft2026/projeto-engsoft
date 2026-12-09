import { USER_ROLES } from "../../../../../../constants/user-roles.js";
import { getRequestContext } from "../../../../../../lib/request-context.js";
import { withRequestLogging } from "../../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../../lib/route-params.js";
import {
    jsonError,
    jsonSuccess,
} from "../../../../../../lib/route-response.js";
import { requireRole } from "../../../../../../modules/auth/guards.js";
import { promotionParamsSchema } from "../../../../../../schemas/promotion-schemas.js";
import { promotionService } from "../../../../../../services/promotion-service.js";

export const POST = withRequestLogging(
    "/api/manager/promotions/[id]/deactivate",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(
                context,
                promotionParamsSchema,
            );
            const promotion = await promotionService.deactivatePromotion(
                manager,
                id,
                getRequestContext(request),
            );
            return jsonSuccess(promotion);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
