import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { getRequestContext } from "../../../../../lib/request-context.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    promotionParamsSchema,
    updatePromotionSchema,
} from "../../../../../schemas/promotion-schemas.js";
import { promotionService } from "../../../../../services/promotion-service.js";

export const PATCH = withRequestLogging(
    "/api/manager/promotions/[id]",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(
                context,
                promotionParamsSchema,
            );
            const body = await readJsonBody(request);
            const changes = parseWithSchema(updatePromotionSchema, body);
            const promotion = await promotionService.updatePromotion(
                manager,
                id,
                changes,
                getRequestContext(request),
            );
            return jsonSuccess(promotion);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
