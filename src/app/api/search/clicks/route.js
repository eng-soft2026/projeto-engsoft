import { getCurrentUser } from "../../../../modules/auth/guards.js";
import { getRequestContext } from "../../../../lib/request-context.js";
import { readJsonBody } from "../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { recordClickSchema } from "../../../../schemas/search-metrics-schemas.js";
import { searchMetricsService } from "../../../../services/search-metrics-service.js";

export const POST = withRequestLogging(
    "/api/search/clicks",
    async (request) => {
        try {
            const body = await readJsonBody(request);
            const input = parseWithSchema(recordClickSchema, body);
            const user = await getCurrentUser();
            const { ipAddress } = getRequestContext(request);
            const result = await searchMetricsService.recordClick(input, {
                user,
                ipAddress,
            });
            return jsonSuccess(result, 201);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
