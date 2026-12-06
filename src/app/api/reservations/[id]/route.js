import { USER_ROLES } from "../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import {
    changeReservationSchema,
    reservationParamsSchema,
} from "../../../../schemas/reservation-schemas.js";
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

export const PATCH = withRequestLogging(
    "/api/reservations/[id]",
    async (request, context) => {
        try {
            const user = await requireRole([USER_ROLES.CUSTOMER]);
            const { id } = await parseRouteParams(
                context,
                reservationParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(changeReservationSchema, body);
            const result = await reservationService.changeReservation(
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
