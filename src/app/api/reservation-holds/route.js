import { USER_ROLES } from "../../../constants/user-roles.js";
import { readJsonBody } from "../../../lib/request-body.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { createReservationHoldSchema } from "../../../schemas/reservation-hold-schemas.js";
import { reservationHoldService } from "../../../services/reservation-hold-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/reservation-holds",
    async (request) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createReservationHoldSchema, body);
            const hold = await reservationHoldService.createHold(
                customer,
                input,
            );
            return jsonSuccess(hold, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
