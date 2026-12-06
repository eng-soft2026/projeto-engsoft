import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { getRequestContext } from "../../../../../lib/request-context.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    adminChangeReservationSchema,
    reservationParamsSchema,
} from "../../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../../services/reservation-service.js";

export const PATCH = withRequestLogging(
    "/api/admin/reservations/[id]",
    async (request, context) => {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { id } = await parseRouteParams(
                context,
                reservationParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(adminChangeReservationSchema, body);
            const result = await reservationService.changeReservationAsAdmin(
                admin,
                id,
                input,
                getRequestContext(request),
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
