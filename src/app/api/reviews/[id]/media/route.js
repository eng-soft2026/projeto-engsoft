import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    createReviewMediaSchema,
    reviewParamsSchema,
} from "../../../../../schemas/review-schemas.js";
import { reviewMediaService } from "../../../../../services/review-media-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/reviews/[id]/media",
    async (request, context) => {
        try {
            const customer = await requireRole([USER_ROLES.CUSTOMER]);
            const { id } = await parseRouteParams(context, reviewParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createReviewMediaSchema, body);
            const result = await reviewMediaService.addMedia(
                customer,
                id,
                input,
            );
            return jsonSuccess(result, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
