import { withRequestLogging } from "../../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../../lib/route-params.js";
import {
    jsonError,
    jsonSuccess,
} from "../../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../../lib/validation.js";
import { getCurrentUser } from "../../../../../../modules/auth/guards.js";
import { hotelParamsSchema } from "../../../../../../schemas/hotel-schemas.js";
import { paginationQuerySchema } from "../../../../../../schemas/pagination.js";
import { publicReviewService } from "../../../../../../services/public-review-service.js";

export const GET = withRequestLogging(
    "/api/public/hotels/[id]/reviews",
    async (request, context) => {
        try {
            const { id } = await parseRouteParams(context, hotelParamsSchema);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                paginationQuerySchema,
                Object.fromEntries(searchParams),
            );
            const viewer = await getCurrentUser();
            const result = await publicReviewService.listHotelReviews(
                id,
                query,
                viewer,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
