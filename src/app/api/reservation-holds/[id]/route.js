import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { reservationHoldParamsSchema } from "../../../../schemas/reservation-hold-schemas.js";
import { reservationHoldService } from "../../../../services/reservation-hold-service.js";

export const DELETE = withRequestLogging(
    "/api/reservation-holds/[id]",
    async (request, context) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const { id } = await parseRouteParams(
                context,
                reservationHoldParamsSchema,
            );
            const result = await reservationHoldService.releaseHold(
                customer,
                id,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
