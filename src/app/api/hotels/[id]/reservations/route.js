import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import { hotelParamsSchema } from "../../../../../schemas/hotel-schemas.js";
import { hotelReservationListQuerySchema } from "../../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../../services/reservation-service.js";

export const GET = withRequestLogging(
    "/api/hotels/[id]/reservations",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(context, hotelParamsSchema);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                hotelReservationListQuerySchema,
                Object.fromEntries(searchParams),
            );
            const result = await reservationService.listHotelReservations(
                manager,
                id,
                query,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
