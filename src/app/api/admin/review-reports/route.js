import { USER_ROLES } from "../../../../constants/user-roles.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { paginationQuerySchema } from "../../../../schemas/pagination.js";
import { listAdminReviewReportsQuerySchema } from "../../../../schemas/review-schemas.js";
import { adminReviewReportService } from "../../../../services/admin-review-report-service.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";

const adminReviewReportsQuerySchema = paginationQuerySchema.extend(
    listAdminReviewReportsQuerySchema.shape,
);

export const GET = withRequestLogging(
    "/api/admin/review-reports",
    async (request) => {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                adminReviewReportsQuerySchema,
                Object.fromEntries(searchParams),
            );
            const result = await adminReviewReportService.listReports(
                admin,
                query,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
