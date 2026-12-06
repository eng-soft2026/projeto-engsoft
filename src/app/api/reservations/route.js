import { USER_ROLES } from "../../../constants/user-roles.js";
import { readJsonBody } from "../../../lib/request-body.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { createReservationSchema } from "../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../services/reservation-service.js";

const CREATED_STATUS = 201;
const OK_STATUS = 200;

export const POST = withRequestLogging("/api/reservations", async (request) => {
    try {
        const customer = await requireRole([USER_ROLES.CUSTOMER]);
        const body = await readJsonBody(request);
        const input = parseWithSchema(createReservationSchema, body);
        const { reservation, isCreated } =
            await reservationService.createReservation(customer, input);
        return jsonSuccess(reservation, isCreated ? CREATED_STATUS : OK_STATUS);
    } catch (error) {
        return jsonError(error, request);
    }
});
