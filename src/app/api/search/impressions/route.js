import { getCurrentUser } from "../../../../modules/auth/guards.js";
import { getRequestContext } from "../../../../lib/request-context.js";
import { readJsonBody } from "../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { recordImpressionsSchema } from "../../../../schemas/search-metrics-schemas.js";
import { searchMetricsService } from "../../../../services/search-metrics-service.js";

export const POST = withRequestLogging(
    "/api/search/impressions",
    async (request) => {
        try {
            const body = await readJsonBody(request);
            const input = parseWithSchema(recordImpressionsSchema, body);
            const user = await getCurrentUser();
            const { ipAddress } = getRequestContext(request);
            const result = await searchMetricsService.recordImpressions(input, {
                user,
                ipAddress,
            });
            return jsonSuccess(result, 201);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
