import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import { reservationParamsSchema } from "../../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../../services/reservation-service.js";

export const POST = withRequestLogging(
    "/api/reservations/[id]/complete",
    async (request, context) => {
        try {
            const user = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(
                context,
                reservationParamsSchema,
            );
            const result = await reservationService.completeReservation(
                user,
                id,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
