import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    createReviewReplySchema,
    reviewParamsSchema,
} from "../../../../../schemas/review-schemas.js";
import { reviewReplyService } from "../../../../../services/review-reply-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/reviews/[id]/replies",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(context, reviewParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createReviewReplySchema, body);
            const result = await reviewReplyService.addReply(
                manager,
                id,
                input,
            );
            return jsonSuccess(result, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
