import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as deactivate } from "../../../../../src/app/api/admin/users/[id]/deactivate/route.js";
import { POST as reactivate } from "../../../../../src/app/api/admin/users/[id]/reactivate/route.js";
import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
} from "../../../../../src/lib/errors.js";
import {
    createJsonRequest,
    createRouteContext,
} from "../../../../helpers/http.js";

const { requireRole, deactivateUser, reactivateUser } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    deactivateUser: vi.fn(),
    reactivateUser: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/admin-user-service.js", () => ({
    adminUserService: { deactivateUser, reactivateUser },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const USER_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";

const REQUEST_HEADERS = Object.freeze({
    "x-request-id": "req-1",
    "x-forwarded-for": "203.0.113.7, 10.0.0.1",
    "user-agent": "Mozilla/5.0",
});

const EXPECTED_CONTEXT = Object.freeze({
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

const ROUTES = [
    { name: "deactivate", handler: deactivate, service: deactivateUser },
    { name: "reactivate", handler: reactivate, service: reactivateUser },
];

function createActionRequest(name, body) {
    return createJsonRequest(
        `http://localhost/api/admin/users/${USER_ID}/${name}`,
        "POST",
        body,
        REQUEST_HEADERS,
    );
}

describe.each(ROUTES)(
    "POST /api/admin/users/:id/$name",
    ({ name, handler, service }) => {
        beforeEach(() => {
            vi.clearAllMocks();
            requireRole.mockResolvedValue(ADMIN);
            service.mockResolvedValue({ id: USER_ID, isActive: false });
        });

        it("runs the action as the administrator and returns the user", async () => {
            const response = await handler(
                createActionRequest(name, { reason: "  Motivo.  " }),
                createRouteContext(USER_ID),
            );

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({
                success: true,
                data: { id: USER_ID, isActive: false },
            });
            expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
            expect(service).toHaveBeenCalledWith(
                ADMIN,
                USER_ID,
                { reason: "Motivo." },
                EXPECTED_CONTEXT,
            );
        });

        it.each([undefined, "", "   "])(
            "returns 400 when the reason is %j (RN108)",
            async (reason) => {
                const response = await handler(
                    createActionRequest(name, { reason }),
                    createRouteContext(USER_ID),
                );

                expect(response.status).toBe(400);
                expect((await response.json()).error.message).toBe(
                    "Informe o motivo da ação.",
                );
                expect(service).not.toHaveBeenCalled();
            },
        );

        it("returns 400 for an id that is not a UUID", async () => {
            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext("user-1"),
            );

            expect(response.status).toBe(400);
            expect(service).not.toHaveBeenCalled();
        });

        it("returns 403 for a user that is not an administrator", async () => {
            requireRole.mockRejectedValueOnce(
                new ForbiddenError("Sem acesso."),
            );

            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext(USER_ID),
            );

            expect(response.status).toBe(403);
            expect(service).not.toHaveBeenCalled();
        });

        it("returns 404 USER_NOT_FOUND for an unknown user", async () => {
            service.mockRejectedValueOnce(
                new NotFoundError("USER_NOT_FOUND", "Usuário não encontrado."),
            );

            const response = await handler(
                createActionRequest(name, { reason: "Motivo." }),
                createRouteContext(USER_ID),
            );

            expect(response.status).toBe(404);
            expect((await response.json()).error.code).toBe("USER_NOT_FOUND");
        });

        it.each(["INVALID_USER_STATUS", "CANNOT_DEACTIVATE_SELF"])(
            "returns 409 %s",
            async (code) => {
                service.mockRejectedValueOnce(
                    new ConflictError(code, "Ação não permitida."),
                );

                const response = await handler(
                    createActionRequest(name, { reason: "Motivo." }),
                    createRouteContext(USER_ID),
                );

                expect(response.status).toBe(409);
                expect((await response.json()).error.code).toBe(code);
            },
        );
    },
);
