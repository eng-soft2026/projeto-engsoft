import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { availabilityQuerySchema } from "../../../schemas/availability-schemas.js";
import { availabilityService } from "../../../services/availability-service.js";

export const GET = withRequestLogging("/api/availability", async (request) => {
    try {
        const { searchParams } = new URL(request.url);
        const query = parseWithSchema(
            availabilityQuerySchema,
            Object.fromEntries(searchParams),
        );
        const result = await availabilityService.listAvailableRooms(query);
        return jsonSuccess(result);
    } catch (error) {
        return jsonError(error, request);
    }
});
