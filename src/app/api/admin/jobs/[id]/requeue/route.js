import { USER_ROLES } from "../../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../../lib/request-body.js";
import { getRequestContext } from "../../../../../../lib/request-context.js";
import { withRequestLogging } from "../../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../../lib/route-params.js";
import {
    jsonError,
    jsonSuccess,
} from "../../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../../lib/validation.js";
import { requireRole } from "../../../../../../modules/auth/guards.js";
import {
    jobParamsSchema,
    requeueJobSchema,
} from "../../../../../../schemas/job-schemas.js";
import { adminJobService } from "../../../../../../services/admin-job-service.js";

export const POST = withRequestLogging(
    "/api/admin/jobs/[id]/requeue",
    async (request, context) => {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { id } = await parseRouteParams(context, jobParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(requeueJobSchema, body);
            const result = await adminJobService.requeueJob(
                admin,
                id,
                input,
                getRequestContext(request),
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
