import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    cancelReservationRoomSchema,
    reservationParamsSchema,
} from "../../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../../services/reservation-service.js";

export const POST = withRequestLogging(
    "/api/reservations/[id]/cancel-room",
    async (request, context) => {
        try {
            const user = await requireRole([
                USER_ROLES.CUSTOMER,
                USER_ROLES.MANAGER,
            ]);
            const { id } = await parseRouteParams(
                context,
                reservationParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(cancelReservationRoomSchema, body);
            const result = await reservationService.cancelReservationRoom(
                user,
                id,
                input,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
