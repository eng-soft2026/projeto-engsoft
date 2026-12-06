import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { reservationParamsSchema } from "../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../services/reservation-service.js";

export const GET = withRequestLogging(
    "/api/reservations/[id]",
    async (request, context) => {
        try {
            const user = await requireRole([
                USER_ROLES.CUSTOMER,
                USER_ROLES.MANAGER,
                USER_ROLES.ADMIN,
            ]);
            const { id } = await parseRouteParams(
                context,
                reservationParamsSchema,
            );
            const reservation = await reservationService.getReservation(
                user,
                id,
            );
            return jsonSuccess(reservation);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
