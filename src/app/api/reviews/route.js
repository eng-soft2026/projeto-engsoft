import { USER_ROLES } from "../../../constants/user-roles.js";
import { readJsonBody } from "../../../lib/request-body.js";
import { withRequestLogging } from "../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../lib/route-response.js";
import { parseWithSchema } from "../../../lib/validation.js";
import { requireRole } from "../../../modules/auth/guards.js";
import { createReviewSchema } from "../../../schemas/review-schemas.js";
import { reviewService } from "../../../services/review-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging("/api/reviews", async (request) => {
    try {
        const customer = await requireRole([USER_ROLES.CUSTOMER]);
        const body = await readJsonBody(request);
        const input = parseWithSchema(createReviewSchema, body);
        const result = await reviewService.createReview(customer, input);
        return jsonSuccess(result, CREATED_STATUS);
    } catch (error) {
        return jsonError(error, request);
    }
});
