import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { homeService } from "../../../services/home-service.js";

export const GET = withRequestLogging("/api/home", async (request) => {
    try {
        const home = await homeService.getHome();
        return jsonSuccess(home);
    } catch (error) {
        return jsonError(error, request);
    }
});
