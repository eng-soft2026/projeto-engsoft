import { createAdminUserActionHandler } from "../../../../../../modules/users/admin-user-action-handler.js";
import { adminUserService } from "../../../../../../services/admin-user-service.js";
import { withRequestLogging } from "../../../../../../lib/request-logging.js";

export const POST = withRequestLogging(
    "/api/admin/users/[id]/reactivate",
    createAdminUserActionHandler(adminUserService.reactivateUser),
);
