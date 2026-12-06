import { USER_ROLES } from "../../../../constants/user-roles.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { paginationQuerySchema } from "../../../../schemas/pagination.js";
import { listAdminUsersQuerySchema } from "../../../../schemas/user-schemas.js";
import { adminUserService } from "../../../../services/admin-user-service.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";

const adminUsersQuerySchema = paginationQuerySchema.extend(
    listAdminUsersQuerySchema.shape,
);

export const GET = withRequestLogging("/api/admin/users", async (request) => {
    try {
        const admin = await requireRole([USER_ROLES.ADMIN]);
        const { searchParams } = new URL(request.url);
        const query = parseWithSchema(
            adminUsersQuerySchema,
            Object.fromEntries(searchParams),
        );
        const result = await adminUserService.listUsers(admin, query);
        return jsonSuccess(result);
    } catch (error) {
        return jsonError(error, request);
    }
});
