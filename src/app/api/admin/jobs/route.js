import { USER_ROLES } from "../../../../constants/user-roles.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { listAdminJobsQuerySchema } from "../../../../schemas/job-schemas.js";
import { adminJobService } from "../../../../services/admin-job-service.js";

export const GET = withRequestLogging("/api/admin/jobs", async (request) => {
    try {
        const admin = await requireRole([USER_ROLES.ADMIN]);
        const { searchParams } = new URL(request.url);
        const query = parseWithSchema(
            listAdminJobsQuerySchema,
            Object.fromEntries(searchParams),
        );
        const result = await adminJobService.listJobs(admin, query);
        return jsonSuccess(result);
    } catch (error) {
        return jsonError(error, request);
    }
});
