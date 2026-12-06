import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH } from "../../../../../src/app/api/admin/reservations/[id]/route.js";
import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
} from "../../../../../src/lib/errors.js";
import { buildGuest } from "../../../../helpers/factories/guest-factory.js";
import {
    createJsonRequest,
    createRouteContext,
} from "../../../../helpers/http.js";

const { requireRole, changeReservationAsAdmin } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    changeReservationAsAdmin: vi.fn(),
}));

vi.mock("../../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../../src/services/reservation-service.js", () => ({
    reservationService: { changeReservationAsAdmin },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const RESERVATION_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";
const ROOM_ID = "11111111-1111-4111-8111-111111111111";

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

const RESULT = Object.freeze({
    reservation: { id: RESERVATION_ID },
    change: { type: "GUESTS", refunds: [] },
});

function createChangeRequest(body) {
    return createJsonRequest(
        `http://localhost/api/admin/reservations/${RESERVATION_ID}`,
        "PATCH",
        body,
        REQUEST_HEADERS,
    );
}

function buildBody(overrides = {}) {
    return {
        reason: "  Pedido do cliente ao suporte.  ",
        guests: [buildGuest({ roomId: ROOM_ID })],
        ...overrides,
    };
}

describe("PATCH /api/admin/reservations/:id", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        changeReservationAsAdmin.mockResolvedValue(RESULT);
    });

    it("changes the reservation as the administrator with the audit context (RF107)", async () => {
        const body = buildBody();

        const response = await PATCH(
            createChangeRequest(body),
            createRouteContext(RESERVATION_ID),
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true, data: RESULT });
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
        expect(changeReservationAsAdmin).toHaveBeenCalledWith(
            ADMIN,
            RESERVATION_ID,
            expect.objectContaining({
                reason: "Pedido do cliente ao suporte.",
                guests: [
                    expect.objectContaining({
                        fullName: body.guests[0].fullName,
                    }),
                ],
            }),
            EXPECTED_CONTEXT,
        );
    });

    it.each([undefined, "", "   "])(
        "returns 400 when the reason is %j (RN108)",
        async (reason) => {
            const response = await PATCH(
                createChangeRequest(buildBody({ reason })),
                createRouteContext(RESERVATION_ID),
            );

            expect(response.status).toBe(400);
            expect(changeReservationAsAdmin).not.toHaveBeenCalled();
        },
    );

    it("returns 400 for a partial stay change", async () => {
        const response = await PATCH(
            createChangeRequest(buildBody({ checkIn: "2026-12-12" })),
            createRouteContext(RESERVATION_ID),
        );

        expect(response.status).toBe(400);
        expect(changeReservationAsAdmin).not.toHaveBeenCalled();
    });

    it("returns 400 for an id that is not a UUID", async () => {
        const response = await PATCH(
            createChangeRequest(buildBody()),
            createRouteContext("reservation-1"),
        );

        expect(response.status).toBe(400);
        expect(changeReservationAsAdmin).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await PATCH(
            createChangeRequest(buildBody()),
            createRouteContext(RESERVATION_ID),
        );

        expect(response.status).toBe(403);
        expect(changeReservationAsAdmin).not.toHaveBeenCalled();
    });

    it("returns 404 RESERVATION_NOT_FOUND for an unknown reservation", async () => {
        changeReservationAsAdmin.mockRejectedValueOnce(
            new NotFoundError(
                "RESERVATION_NOT_FOUND",
                "Reserva não encontrada.",
            ),
        );

        const response = await PATCH(
            createChangeRequest(buildBody()),
            createRouteContext(RESERVATION_ID),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe(
            "RESERVATION_NOT_FOUND",
        );
    });

    it("returns 409 RESERVATION_CANNOT_BE_CHANGED", async () => {
        changeReservationAsAdmin.mockRejectedValueOnce(
            new ConflictError(
                "RESERVATION_CANNOT_BE_CHANGED",
                "A reserva não pode ser alterada.",
            ),
        );

        const response = await PATCH(
            createChangeRequest(buildBody()),
            createRouteContext(RESERVATION_ID),
        );

        expect(response.status).toBe(409);
        expect((await response.json()).error.code).toBe(
            "RESERVATION_CANNOT_BE_CHANGED",
        );
    });
});
