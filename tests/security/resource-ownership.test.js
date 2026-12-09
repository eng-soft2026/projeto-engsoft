import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/reservations/[id]/route.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createRouteContext } from "../helpers/http.js";

const { auth, users, findByIdWithHotel } = vi.hoisted(() => ({
    auth: vi.fn(),
    users: new Map(),
    findByIdWithHotel: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.js", () => ({ auth }));
vi.mock(
    "../../src/repositories/user-repository.js",
    async (importOriginal) => ({
        ...(await importOriginal()),
        userRepository: {
            findById: vi.fn(async (id) => users.get(id) ?? null),
        },
    }),
);
vi.mock(
    "../../src/repositories/reservation-repository.js",
    async (importOriginal) => ({
        ...(await importOriginal()),
        reservationRepository: { findByIdWithHotel },
    }),
);

const RESERVATION_ID = "c2d3e4f5-a6b7-4c8d-9e0f-1a2b3c4d5e6f";
const MISSING_RESERVATION_ID = "d3e4f5a6-b7c8-4d9e-8f1a-2b3c4d5e6f7a";
const OWNER_CUSTOMER = Object.freeze({
    id: "customer-owner",
    role: "CUSTOMER",
    isActive: true,
});
const OTHER_CUSTOMER = Object.freeze({
    id: "customer-other",
    role: "CUSTOMER",
    isActive: true,
});
const OTHER_MANAGER = Object.freeze({
    id: "manager-other",
    role: "MANAGER",
    isActive: true,
});
const STORED_RESERVATION = Object.freeze({
    id: RESERVATION_ID,
    userId: OWNER_CUSTOMER.id,
    rooms: [
        {
            room: {
                unit: {
                    id: "unit-1",
                    hotel: {
                        id: "hotel-1",
                        ownerUserId: "manager-owner",
                        managers: [{ userId: "manager-co" }],
                    },
                },
            },
        },
    ],
});

function signInAs(user) {
    users.set(user.id, user);
    auth.mockResolvedValue({ user: { id: user.id } });
}

async function getReservation(id) {
    const response = await GET(
        new Request(`http://localhost/api/reservations/${id}`),
        createRouteContext(id),
    );
    return { status: response.status, body: await response.json() };
}

describe("another user's resource answers 404 (IDOR)", () => {
    beforeEach(() => {
        users.clear();
        auth.mockReset();
        findByIdWithHotel
            .mockReset()
            .mockImplementation(async (id) =>
                id === RESERVATION_ID ? STORED_RESERVATION : null,
            );
    });

    it.each([
        ["another customer", OTHER_CUSTOMER],
        ["a manager of another hotel", OTHER_MANAGER],
    ])(
        "hides the reservation from %s like a missing one",
        async (_label, user) => {
            signInAs(user);

            const foreign = await getReservation(RESERVATION_ID);
            const missing = await getReservation(MISSING_RESERVATION_ID);

            expect(foreign.status).toBe(404);
            expect(foreign.body.error.code).toBe(
                ERROR_CODES.RESERVATION_NOT_FOUND,
            );
            expect(foreign.body).toEqual(missing.body);
            expect(JSON.stringify(foreign.body)).not.toContain(
                OWNER_CUSTOMER.id,
            );
        },
    );
});
