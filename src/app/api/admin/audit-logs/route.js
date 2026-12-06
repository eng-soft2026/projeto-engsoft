import { USER_ROLES } from "../../../../constants/user-roles.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../lib/validation.js";
import { requireRole } from "../../../../modules/auth/guards.js";
import { listAuditLogsQuerySchema } from "../../../../schemas/audit-log-schemas.js";
import { adminAuditLogService } from "../../../../services/admin-audit-log-service.js";
import { withRequestLogging } from "../../../../lib/request-logging.js";

export const GET = withRequestLogging(
    "/api/admin/audit-logs",
    async (request) => {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { searchParams } = new URL(request.url);
            const query = parseWithSchema(
                listAuditLogsQuerySchema,
                Object.fromEntries(searchParams),
            );
            const result = await adminAuditLogService.listAuditLogs(
                admin,
                query,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
