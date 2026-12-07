import { USER_ROLES } from "../../constants/user-roles.js";
import { readJsonBody } from "../../lib/request-body.js";
import { getRequestContext } from "../../lib/request-context.js";
import { parseRouteParams } from "../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../lib/route-response.js";
import { parseWithSchema } from "../../lib/validation.js";
import {
    adminReviewReportActionSchema,
    reviewReportParamsSchema,
} from "../../schemas/review-schemas.js";
import { requireRole } from "../auth/guards.js";

export function createAdminReviewReportActionHandler(perform) {
    return async function handleAdminReviewReportAction(request, context) {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { id } = await parseRouteParams(
                context,
                reviewReportParamsSchema,
            );
            const body = await readJsonBody(request);
            const input = parseWithSchema(adminReviewReportActionSchema, body);
            const result = await perform(
                admin,
                id,
                input,
                getRequestContext(request),
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    };
}
