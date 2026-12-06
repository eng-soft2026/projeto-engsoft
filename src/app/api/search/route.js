import { getCurrentUser } from "../../../modules/auth/guards.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { paginationQuerySchema } from "../../../schemas/pagination.js";
import { searchQuerySchema } from "../../../schemas/search-schemas.js";
import { searchService } from "../../../services/search-service.js";

export const GET = withRequestLogging("/api/search", async (request) => {
    try {
        const params = Object.fromEntries(new URL(request.url).searchParams);
        const query = parseWithSchema(searchQuerySchema, params);
        const pagination = parseWithSchema(paginationQuerySchema, params);
        const user = await getCurrentUser();
        const result = await searchService.search(query, pagination, {
            user,
        });
        return jsonSuccess(result);
    } catch (error) {
        return jsonError(error, request);
    }
});
