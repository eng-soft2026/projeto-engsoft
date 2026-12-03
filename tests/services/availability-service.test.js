import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createAvailabilityService } from "../../src/services/availability-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const RESERVATION_ID = "33333333-3333-4333-8333-333333333333";
const TRANSACTION_CLIENT = { name: "transaction" };
const NOW = "2026-12-02T15:00:00.000Z";

const STORED_ROOM = {
    id: ROOM_A,
    number: "101",
    floor: 1,
    isAccessible: false,
    roomType: { id: "type-1", name: "Standard", maxGuests: 2 },
};

function createRepository(overrides = {}) {
    return {
        findPublicUnit: vi.fn().mockResolvedValue({ id: UNIT_ID }),
        findAvailableRooms: vi.fn().mockResolvedValue([STORED_ROOM]),
        findUnavailableRoomIds: vi.fn().mockResolvedValue([]),
        lockRooms: vi.fn(async (roomIds) => roomIds),
        ...overrides,
    };
}

function createService(repository = createRepository()) {
    const clock = createFakeClock(NOW);
    const service = createAvailabilityService({
        availabilityRepository: repository,
        clock: clock.now,
    });
    return { service, repository, clock };
}

function buildQuery(overrides = {}) {
    return {
        unitId: UNIT_ID,
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        guests: 2,
        ...overrides,
    };
}

const STAY = {
    checkIn: new Date("2026-12-10T00:00:00.000Z"),
    checkOut: new Date("2026-12-12T00:00:00.000Z"),
};

describe("availabilityService.listAvailableRooms", () => {
    it("lists the free rooms of a public unit for the period and guests", async () => {
        const { service, repository } = createService();

        const result = await service.listAvailableRooms(buildQuery());

        expect(result).toEqual({
            unitId: UNIT_ID,
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            guests: 2,
            rooms: [STORED_ROOM],
        });
        expect(repository.findAvailableRooms).toHaveBeenCalledWith(
            { unitId: UNIT_ID, guests: 2 },
            STAY,
            { now: new Date(NOW) },
        );
    });

    it("answers 404 for a unit that is not public", async () => {
        const repository = createRepository({
            findPublicUnit: vi.fn().mockResolvedValue(null),
        });
        const { service } = createService(repository);

        await expect(
            service.listAvailableRooms(buildQuery()),
        ).rejects.toMatchObject({ code: ERROR_CODES.UNIT_NOT_FOUND });
        expect(repository.findAvailableRooms).not.toHaveBeenCalled();
    });

    it("accepts a stay starting today in Sao Paulo", async () => {
        const { service } = createService();

        await expect(
            service.listAvailableRooms(
                buildQuery({ checkIn: "2026-12-02", checkOut: "2026-12-03" }),
            ),
        ).resolves.toMatchObject({ checkIn: "2026-12-02" });
    });

    it.each([
        ["check-in in the past", "2026-12-01", "2026-12-03"],
        ["check-out not after check-in", "2026-12-10", "2026-12-10"],
        ["check-in more than one year ahead", "2027-12-03", "2027-12-05"],
    ])("rejects %s", async (_, checkIn, checkOut) => {
        const { service, repository } = createService();

        await expect(
            service.listAvailableRooms(buildQuery({ checkIn, checkOut })),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_PERIOD });
        expect(repository.findPublicUnit).not.toHaveBeenCalled();
    });

    it("accepts a check-in exactly one year ahead", async () => {
        const { service } = createService();

        await expect(
            service.listAvailableRooms(
                buildQuery({ checkIn: "2027-12-02", checkOut: "2027-12-03" }),
            ),
        ).resolves.toMatchObject({ checkIn: "2027-12-02" });
    });
});

describe("availabilityService.assertRoomsAvailable", () => {
    it("locks the rooms in a stable order and checks them in the transaction", async () => {
        const { service, repository } = createService();

        await service.assertRoomsAvailable(
            [ROOM_B, ROOM_A, ROOM_B],
            STAY,
            TRANSACTION_CLIENT,
        );

        expect(repository.lockRooms).toHaveBeenCalledWith(
            [ROOM_A, ROOM_B],
            TRANSACTION_CLIENT,
        );
        expect(repository.findUnavailableRoomIds).toHaveBeenCalledWith(
            { roomIds: [ROOM_A, ROOM_B] },
            STAY,
            { now: new Date(NOW), excludeReservationId: undefined },
            TRANSACTION_CLIENT,
        );
    });

    it("ignores the caller's own reservation hold", async () => {
        const { service, repository } = createService();

        await service.assertRoomsAvailable([ROOM_A], STAY, TRANSACTION_CLIENT, {
            excludeReservationId: RESERVATION_ID,
        });

        expect(repository.findUnavailableRoomIds).toHaveBeenCalledWith(
            { roomIds: [ROOM_A] },
            STAY,
            { now: new Date(NOW), excludeReservationId: RESERVATION_ID },
            TRANSACTION_CLIENT,
        );
    });

    it("answers 409 when a room is unavailable", async () => {
        const repository = createRepository({
            findUnavailableRoomIds: vi.fn().mockResolvedValue([ROOM_B]),
        });
        const { service } = createService(repository);

        await expect(
            service.assertRoomsAvailable(
                [ROOM_A, ROOM_B],
                STAY,
                TRANSACTION_CLIENT,
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
    });

    it("answers 409 when a room does not exist", async () => {
        const repository = createRepository({
            lockRooms: vi.fn().mockResolvedValue([ROOM_A]),
        });
        const { service } = createService(repository);

        await expect(
            service.assertRoomsAvailable(
                [ROOM_A, ROOM_B],
                STAY,
                TRANSACTION_CLIENT,
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
    });

    it("does nothing without rooms", async () => {
        const { service, repository } = createService();

        await service.assertRoomsAvailable([], STAY, TRANSACTION_CLIENT);

        expect(repository.lockRooms).not.toHaveBeenCalled();
    });
});
