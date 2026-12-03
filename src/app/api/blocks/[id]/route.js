import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { availabilityBlockParamsSchema } from "../../../../schemas/availability-block-schemas.js";
import { availabilityBlockService } from "../../../../services/availability-block-service.js";

export const DELETE = withRequestLogging(
    "/api/blocks/[id]",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(
                context,
                availabilityBlockParamsSchema,
            );
            const result = await availabilityBlockService.deleteBlock(
                manager,
                id,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
