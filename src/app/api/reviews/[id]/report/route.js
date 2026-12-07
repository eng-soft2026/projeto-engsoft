import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import {
    createReviewReportSchema,
    reviewParamsSchema,
} from "../../../../../schemas/review-schemas.js";
import { reviewReportService } from "../../../../../services/review-report-service.js";

const CREATED_STATUS = 201;

export const POST = withRequestLogging(
    "/api/reviews/[id]/report",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(context, reviewParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createReviewReportSchema, body);
            const result = await reviewReportService.reportReview(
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
