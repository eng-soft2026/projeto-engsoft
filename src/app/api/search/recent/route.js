import { requireAuth } from "../../../../modules/auth/guards.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { searchHistoryService } from "../../../../services/search-history-service.js";

export const GET = withRequestLogging("/api/search/recent", async (request) => {
    try {
        const user = await requireAuth();
        const result = await searchHistoryService.listRecent(user);
        return jsonSuccess(result);
    } catch (error) {
        return jsonError(error, request);
    }
});
