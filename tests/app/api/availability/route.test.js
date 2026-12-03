import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/availability/route.js";
import { ERROR_CODES, NotFoundError } from "../../../../src/lib/errors.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

const { auth, listAvailableRooms } = vi.hoisted(() => ({
    auth: vi.fn(),
    listAvailableRooms: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/auth.js", () => ({ auth }));
vi.mock("../../../../src/services/availability-service.js", () => ({
    availabilityService: { listAvailableRooms },
}));

function createRequest(query) {
    const params = new URLSearchParams(query);
    return new Request(`http://localhost/api/availability?${params}`);
}

const VALID_QUERY = {
    unitId: UNIT_ID,
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    guests: "2",
};

describe("GET /api/availability", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        auth.mockResolvedValue(null);
        listAvailableRooms.mockResolvedValue({ unitId: UNIT_ID, rooms: [] });
    });

    it("answers 200 without a session", async () => {
        const response = await GET(createRequest(VALID_QUERY));

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({
            unitId: UNIT_ID,
            rooms: [],
        });
        expect(listAvailableRooms).toHaveBeenCalledWith({
            unitId: UNIT_ID,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            guests: 2,
        });
    });

    it("answers 400 for invalid dates without calling the service", async () => {
        const response = await GET(
            createRequest({ ...VALID_QUERY, checkOut: "2026-12-09" }),
        );

        expect(response.status).toBe(400);
        expect(listAvailableRooms).not.toHaveBeenCalled();
    });

    it("answers 404 for a unit that is not public", async () => {
        listAvailableRooms.mockRejectedValue(
            new NotFoundError(ERROR_CODES.UNIT_NOT_FOUND, "Unit not found."),
        );

        const response = await GET(createRequest(VALID_QUERY));

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe("UNIT_NOT_FOUND");
    });
});
