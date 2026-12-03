import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { readJsonBody } from "../../../../../lib/request-body.js";
import { withRequestLogging } from "../../../../../lib/request-logging.js";
import { parseRouteParams } from "../../../../../lib/route-params.js";
import { jsonError, jsonSuccess } from "../../../../../lib/route-response.js";
import { parseWithSchema } from "../../../../../lib/validation.js";
import { requireRole } from "../../../../../modules/auth/guards.js";
import { createAvailabilityBlockSchema } from "../../../../../schemas/availability-block-schemas.js";
import { paginationQuerySchema } from "../../../../../schemas/pagination.js";
import { roomParamsSchema } from "../../../../../schemas/room-schemas.js";
import { availabilityBlockService } from "../../../../../services/availability-block-service.js";

const CREATED_STATUS = 201;

export const GET = withRequestLogging(
    "/api/rooms/[id]/blocks",
    async (request, context) => {
        try {
            const user = await requireRole([
                USER_ROLES.MANAGER,
                USER_ROLES.ADMIN,
            ]);
            const { id } = await parseRouteParams(context, roomParamsSchema);
            const { searchParams } = new URL(request.url);
            const pagination = parseWithSchema(
                paginationQuerySchema,
                Object.fromEntries(searchParams),
            );
            const result = await availabilityBlockService.listRoomBlocks(
                user,
                id,
                pagination,
            );
            return jsonSuccess(result);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);

export const POST = withRequestLogging(
    "/api/rooms/[id]/blocks",
    async (request, context) => {
        try {
            const manager = await requireRole([USER_ROLES.MANAGER]);
            const { id } = await parseRouteParams(context, roomParamsSchema);
            const body = await readJsonBody(request);
            const input = parseWithSchema(createAvailabilityBlockSchema, body);
            const block = await availabilityBlockService.createRoomBlock(
                manager,
                id,
                input,
            );
            return jsonSuccess(block, CREATED_STATUS);
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
