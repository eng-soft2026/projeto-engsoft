import { USER_ROLES } from "../../constants/user-roles.js";
import { readJsonBody } from "../../lib/request-body.js";
import { getRequestContext } from "../../lib/request-context.js";
import { parseRouteParams } from "../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../lib/route-response.js";
import { parseWithSchema } from "../../lib/validation.js";
import {
    adminUserActionSchema,
    userParamsSchema,
} from "../../schemas/user-schemas.js";
import { requireRole } from "../auth/guards.js";

export function createAdminUserActionHandler(perform) {
    return async function handleAdminUserAction(request, context) {
        try {
            const admin = await requireRole([USER_ROLES.ADMIN]);
            const { id } = await parseRouteParams(context, userParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(adminUserActionSchema, body);
            const user = await perform(
                admin,
                id,
                input,
                getRequestContext(request),
            );
            return jsonSuccess(user);
        } catch (error) {
            return jsonError(error, request);
        }
    };
}
