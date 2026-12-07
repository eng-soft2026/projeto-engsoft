import { createAdminReviewReportActionHandler } from "../../../../../../modules/reviews/admin-review-report-action-handler.js";
import { adminReviewReportService } from "../../../../../../services/admin-review-report-service.js";
import { withRequestLogging } from "../../../../../../lib/request-logging.js";

export const POST = withRequestLogging(
    "/api/admin/review-reports/[id]/accept",
    createAdminReviewReportActionHandler(adminReviewReportService.acceptReport),
);
